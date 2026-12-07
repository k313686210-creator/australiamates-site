'use strict';
/*
 * 澳塔 · Supabase 适配层
 * 提供与原 Cloudflare 版 /api/* 完全相同的 api(path, data) 接口和返回结构,
 * 所以 live.js 里的界面代码不需要关心后端换了。
 * 所有写操作都走数据库里的服务端函数(见 supabase/migrations),
 * 这里只负责把前端请求翻译成 Supabase 调用,并把返回数据整理成界面期望的形状。
 */
(function (root) {
  const IMAGE_CATEGORIES = ['camp', 'cycle', 'food', 'coffee', 'games', 'learn', 'arts', 'beach'];

  function fail(code, status) { const e = new Error(code); e.code = code; if (status) e.status = status; return e; }

  // 把 Supabase / PostgREST 错误翻译成界面认识的错误码。
  // 数据库函数用 RAISE EXCEPTION 'event_full' 这种方式抛错,message 就是错误码本身。
  function wrap(error) {
    const msg = (error && error.message) || '';
    if (/^[a-z][a-z_]*$/.test(msg)) return fail(msg);
    if (/JWT|not authenticated|refresh token/i.test(msg)) return fail('sign_in_required', 401);
    if (error && error.code === '42501') return fail('not_authorised', 403);   // 无权限 / 行级权限拒绝
    if (error && error.code === '23505') return fail('request_already_exists', 409);
    if (typeof console !== 'undefined') console.error('Australia Mates API error', error);
    return fail('service_unavailable', 503);
  }
  function wrapAuth(error) {
    const msg = (error && error.message) || '';
    if (/invalid login|invalid credentials/i.test(msg)) return fail('invalid_credentials', 400);
    if (/password/i.test(msg) && /(weak|short|least|characters|should|strong|pwned)/i.test(msg)) return fail('weak_password', 422);
    if (/expired|invalid/i.test(msg)) return fail('invalid_code');
    if (/rate|seconds|too many/i.test(msg)) return fail('too_many_requests', 429);
    if (typeof console !== 'undefined') console.error('Australia Mates auth error', error);
    return fail('service_unavailable', 503);
  }

  function createApi(sb, policies) {
    const data = r => { if (r.error) throw wrap(r.error); return r.data; };
    const ignoreDuplicate = r => { if (r.error && r.error.code !== '23505') throw wrap(r.error); };

    async function currentUser() {
      const r = await sb.auth.getSession();
      const s = r && r.data && r.data.session;
      if (!s) throw fail('sign_in_required', 401);
      return s.user;
    }

    // 数据库行 → 界面使用的活动对象(与原 mapEvent 一致)
    function mapEvent(e, host, joined) {
      return {
        id: e.id, ownerId: e.owner_id, title: e.title, city: e.city, cat: e.category,
        date: e.local_date, time: String(e.local_time).slice(0, 5),
        place: e.place, meetingNotes: e.meeting_notes || '', locationSource: e.location_source || 'sample',
        lat: Number(e.lat), lng: Number(e.lng), desc: e.description, gear: e.gear,
        capacity: e.capacity, business: !!e.is_business, host, joined: Number(joined),
        status: e.status || 'approved', reviewNote: e.review_note || null,
        image: IMAGE_CATEGORIES.includes(e.category) ? e.category : 'forest',
        cover: e.cover_path ? ((root.AM_CONFIG || {}).SUPABASE_URL || '') + '/storage/v1/object/public/event-covers/' + e.cover_path : null
      };
    }

    const newest = { ascending: false };

    async function api(path, body) {
      const [route, queryString] = String(path).split('?');
      const [p0, p1, p2, p3] = route.split('/');
      const query = new URLSearchParams(queryString || '');
      const post = body !== undefined;
      const d = body || {};

      if (p0 === 'policies' && !post) return policies;
      // 本地商家名录:公开接口,不需要登录,只返回已通过审核商家的公开字段
      if (p0 === 'stores' && !post) return data(await sb.rpc('merchant_directory_list'));

      // 访客浏览:已通过的活动,隐藏精确地点、集合说明和发起人
      if (p0 === 'events' && p1 === 'public' && !post) {
        const rows = data(await sb.rpc('public_event_list'));
        return { events: rows.map(e => mapEvent({ ...e, owner_id: null, place: '', meeting_notes: '', location_source: 'sample', gear: '', status: 'approved' }, '', e.joined)) };
      }

      const user = await currentUser();

      // ───── 当前用户 ─────
      if (p0 === 'me' && !post) {
        const [profile, host, merchant, admin] = await Promise.all([
          sb.from('profiles').select('*').eq('id', user.id).maybeSingle(),
          sb.from('host_applications').select('*').eq('user_id', user.id).maybeSingle(),
          sb.from('merchant_applications').select('*').eq('user_id', user.id).maybeSingle(),
          sb.rpc('is_admin')
        ]);
        [profile, host, merchant, admin].forEach(r => { if (r.error) throw wrap(r.error); });
        if (profile.data) Promise.resolve(sb.rpc('touch_login')).catch(() => {});
        return {
          id: user.id, email: user.email, admin: admin.data === true, profile: profile.data,
          accountStatus: (profile.data && profile.data.account_status) || 'active',
          emailVerification: 'email', version: policies.version, host: host.data, merchant: merchant.data
        };
      }

      // ───── 活动广场(只含已通过、且未与我互相屏蔽的活动) ─────
      if (p0 === 'events' && !post && !p1) {
        const rows = data(await sb.from('event_feed').select('*').order('starts_at').limit(200));
        return { events: rows.map(e => mapEvent(e, e.host_name, e.joined)) };
      }

      // ───── 我的活动:自己发布的 + 报名过的 + 收藏的 ─────
      if (p0 === 'mine' && !post) {
        const [own, requests, saved, incoming, reports, me] = await Promise.all([
          sb.from('events').select('*').eq('owner_id', user.id).order('starts_at'),
          sb.from('event_requests').select('*').eq('user_id', user.id),
          sb.from('saved_events').select('event_id').eq('user_id', user.id),
          sb.rpc('incoming_requests'),
          sb.from('reports').select('id,event_id,status,created_at').eq('reporter_id', user.id),
          sb.from('profiles').select('display_name').eq('id', user.id).maybeSingle()
        ]);
        [own, requests, saved, incoming, reports, me].forEach(r => { if (r.error) throw wrap(r.error); });
        const ownIds = new Set(own.data.map(e => e.id));
        const otherIds = [...new Set([...requests.data.map(r => r.event_id), ...saved.data.map(s => s.event_id)])]
          .filter(id => !ownIds.has(id));
        let others = [];
        if (otherIds.length) {
          others = data(await sb.from('event_feed').select('*').in('id', otherIds)).map(e => mapEvent(e, e.host_name, e.joined));
        }
        const approvedBy = {};
        incoming.data.forEach(r => { if (r.status === 'approved') approvedBy[r.event_id] = (approvedBy[r.event_id] || 0) + 1; });
        const myName = me.data ? me.data.display_name : '';
        const mine = own.data.map(e => mapEvent(e, myName, 1 + (approvedBy[e.id] || 0)));
        return {
          events: [...mine, ...others], requests: requests.data, saved: saved.data,
          incoming: incoming.data.map(r => ({ ...r, title: r.event_title })), reports: reports.data
        };
      }

      // ───── 资料与申请 ─────
      if (p0 === 'profile' && post && p1 === 'details') {
        data(await sb.rpc('save_profile_details', {
          p_gender: d.gender, p_birth_year: d.birthYear || null, p_interests: d.interests || [],
          p_bio: d.bio || null, p_show: d.show === true
        }));
        return { ok: true };
      }
      if (p0 === 'profile' && post && p1 === 'avatar') {
        if (d.preset) {
          data(await sb.rpc('set_avatar', { p_path: 'preset:' + String(d.preset) }));
        } else if (d.blob) {
          const path = user.id + '/' + Date.now() + '.jpg';
          const up = await sb.storage.from('avatars').upload(path, d.blob, { contentType: 'image/jpeg', upsert: false });
          if (up.error) { if (typeof console !== 'undefined') console.error('avatar upload', up.error); throw fail('upload_failed'); }
          data(await sb.rpc('set_avatar', { p_path: path }));
        } else {
          data(await sb.rpc('set_avatar', { p_path: null }));
        }
        return { ok: true };
      }
      if (p0 === 'members' && !post) {
        const ids = (query.get('ids') || '').split(',').filter(Boolean).slice(0, 50);
        return { members: ids.length ? data(await sb.rpc('member_cards', { p_ids: ids })) : [] };
      }
      if (p0 === 'profile' && post) {
        data(await sb.rpc('upsert_profile', {
          p_name: d.name, p_city: d.city, p_phone: d.phone || null, p_adult: d.adult === true,
          p_accepted: d.accepted === true, p_version: d.version
        }));
        return { ok: true };
      }
      if (p0 === 'hosts' && post) {
        data(await sb.rpc('apply_host', {
          p_experience: d.experience, p_email: d.email, p_phone: d.phone || null,
          p_accepted: d.accepted === true, p_version: d.version
        }));
        return { ok: true };
      }
      if (p0 === 'merchants' && p1 === 'media' && post) {
        const path = user.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        const up = await sb.storage.from('merchant-media').upload(path, d.blob, { contentType: 'image/jpeg', upsert: false });
        if (up.error) { if (typeof console !== 'undefined') console.error('merchant media upload', up.error); throw fail('upload_failed'); }
        return { path };
      }
      if (p0 === 'merchants' && post) {
        data(await sb.rpc('apply_merchant', {
          p_name: d.name, p_email: d.email, p_city: d.city, p_type: d.type, p_plan: d.plan,
          p_phone: d.phone || null, p_abn: d.abn || null, p_address: d.address || null,
          p_lat: d.lat == null ? null : Number(d.lat), p_lng: d.lng == null ? null : Number(d.lng),
          p_intro: d.intro || '', p_cover: d.cover || null, p_photos: Array.isArray(d.photos) ? d.photos : [],
          p_adult: d.adult === true, p_accepted: d.accepted === true, p_version: d.version
        }));
        return { ok: true };
      }

      // ───── 发布活动 ─────
      if (p0 === 'events' && post && !p1) {
        const id = data(await sb.rpc('create_event', {
          p_title: d.title, p_city: d.city, p_cat: d.cat, p_date: d.date, p_time: d.time,
          p_desc: d.desc, p_gear: d.gear || '', p_address: d.address, p_meeting_notes: d.meetingNotes || '',
          p_lat: d.lat, p_lng: d.lng, p_location_confirmed: d.locationConfirmed === true,
          p_capacity: d.capacity, p_business: d.business === true, p_planning_only: d.planningOnly === true,
          p_accepted: d.accepted === true, p_version: d.version
        }));
        return { ok: true, id };
      }

      // ───── 编辑活动 / 封面图 / 活动聊天 ─────
      if (p0 === 'events' && post && p1 && p2 === 'edit') {
        data(await sb.rpc('update_event', {
          p_event_id: p1, p_title: d.title, p_cat: d.cat, p_date: d.date, p_time: d.time,
          p_desc: d.desc, p_gear: d.gear || '', p_address: d.address, p_meeting_notes: d.meetingNotes || '',
          p_lat: d.lat, p_lng: d.lng, p_location_confirmed: d.locationConfirmed === true,
          p_capacity: d.capacity, p_planning_only: d.planningOnly === true
        }));
        return { ok: true };
      }
      if (p0 === 'events' && post && p1 && p2 === 'cover') {
        const path = user.id + '/' + p1 + '-' + Date.now() + '.jpg';
        const up = await sb.storage.from('event-covers').upload(path, d.blob, { contentType: 'image/jpeg', upsert: false });
        if (up.error) { if (typeof console !== 'undefined') console.error('cover upload', up.error); throw fail('upload_failed'); }
        data(await sb.rpc('set_event_cover', { p_event_id: p1, p_path: path }));
        return { ok: true };
      }
      if (p0 === 'events' && p1 && p2 === 'messages') {
        if (post) { data(await sb.rpc('send_event_message', { p_event_id: p1, p_body: d.body })); return { ok: true }; }
        return { messages: data(await sb.rpc('list_event_messages', { p_event_id: p1 })), me: user.id };
      }

      // ───── 针对某场活动的操作 ─────
      if (p0 === 'events' && post && p1 && p2) {
        if (p2 === 'request') {
          data(await sb.rpc('request_join', {
            p_event_id: p1, p_message: d.message, p_share_contact: d.shareContact === true,
            p_accepted: d.accepted === true, p_version: d.version
          }));
          return { ok: true };
        }
        if (p2 === 'withdraw') { data(await sb.rpc('withdraw_request', { p_event_id: p1 })); return { ok: true }; }
        if (p2 === 'cancel') { data(await sb.rpc('cancel_event', { p_event_id: p1 })); return { ok: true }; }
        if (p2 === 'save') {
          if (d.saved === true) ignoreDuplicate(await sb.from('saved_events').insert({ user_id: user.id, event_id: p1 }));
          else data(await sb.from('saved_events').delete().eq('user_id', user.id).eq('event_id', p1));
          return { ok: true };
        }
        if (p2 === 'report') {
          data(await sb.from('reports').insert({ reporter_id: user.id, event_id: p1, reason: d.reason }));
          return { ok: true };
        }
        if (p2 === 'block') {
          const ev = data(await sb.from('event_feed').select('owner_id').eq('id', p1).maybeSingle());
          if (!ev) throw fail('event_unavailable', 404);
          if (ev.owner_id === user.id) throw fail('cannot_block_self');
          ignoreDuplicate(await sb.from('blocks').insert({ blocker_id: user.id, blocked_id: ev.owner_id }));
          return { ok: true };
        }
      }
      if (p0 === 'requests' && post && p1) {
        data(await sb.rpc('decide_request', { p_request_id: p1, p_status: d.status }));
        return { ok: true };
      }

      // ───── 账号数据 ─────
      if (p0 === 'export' && !post) return data(await sb.rpc('export_my_data'));
      if (p0 === 'delete-account' && post) {
        data(await sb.rpc('delete_my_account', { p_confirm: d.confirm }));
        try { await sb.auth.signOut(); } catch (e) { /* 账号已删除,本地会话清理失败可忽略 */ }
        return { ok: true };
      }

      // ───── 管理后台 ─────
      if (p0 === 'admin' && p1 === 'stats' && !post) return data(await sb.rpc('admin_stats'));
      if (p0 === 'admin' && !p1 && !post) {
        const [hosts, merchants, events, reports] = await Promise.all([
          sb.from('host_applications').select('*, profiles(display_name)').order('created_at', newest).limit(100),
          sb.from('merchant_applications').select('*').order('created_at', newest).limit(100),
          sb.from('events').select('*, profiles!owner_id(display_name)').order('created_at', newest).limit(100),
          sb.from('reports').select('*').order('created_at', newest).limit(100)
        ]);
        [hosts, merchants, events, reports].forEach(r => { if (r.error) throw wrap(r.error); });
        return {
          hosts: hosts.data.map(h => ({ ...h, display_name: h.profiles && h.profiles.display_name })),
          merchants: merchants.data,
          events: events.data.map(e => mapEvent(e, e.profiles && e.profiles.display_name, 1)),
          reports: reports.data.map(r => ({ ...r, userId: r.reporter_id }))
        };
      }
      if (p0 === 'admin' && p1 === 'members' && !p2 && !post) {
        const page = Math.max(1, Math.min(10000, Number(query.get('page')) || 1));
        const rows = data(await sb.rpc('admin_list_members', { p_q: query.get('q') || '', p_page: page }));
        return {
          members: rows.map(m => ({ ...m, status: m.account_status })),
          total: rows.length ? Number(rows[0].total) : 0, page, pageSize: 25
        };
      }
      if (p0 === 'admin' && p1 === 'members' && p2 && post) {
        data(await sb.rpc('admin_set_member_status', { p_user: p2, p_status: d.status, p_note: d.note }));
        return { ok: true };
      }
      if (p0 === 'admin' && p1 === 'merchants' && p2 && p3 === 'paid' && post) {
        const until = data(await sb.rpc('admin_set_merchant_paid', { p_id: p2, p_days: Number(d.days), p_plan: d.plan, p_note: d.note || '' }));
        return { ok: true, until };
      }
      if (p0 === 'admin' && p1 && p2 && post) {
        data(await sb.rpc('admin_review', { p_kind: p1, p_id: p2, p_status: d.status, p_note: d.note }));
        return { ok: true };
      }

      throw fail('not_found', 404);
    }

    // 邮箱验证码登录(首次登录自动创建账号)
    const auth = {
      async sendCode(email) {
        const r = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
        if (r.error) throw wrapAuth(r.error);
      },
      async verifyCode(email, token) {
        const r = await sb.auth.verifyOtp({ email, token, type: 'email' });
        if (r.error) throw wrapAuth(r.error);
      },
      async signInPassword(email, password) {
        const r = await sb.auth.signInWithPassword({ email, password });
        if (r.error) throw wrapAuth(r.error);
      },
      async setPassword(password) {
        const r = await sb.auth.updateUser({ password });
        if (r.error) throw wrapAuth(r.error);
      },
      async signOut() { await sb.auth.signOut(); }
    };

    return { api, auth };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { createApi, fail };

  if (typeof window !== 'undefined') {
    const cfg = window.AM_CONFIG || {};
    const policies = window.AM_POLICIES;
    if (window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
      const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
      window.AM = createApi(sb, policies);
    } else {
      // 尚未配置 Supabase:条款仍可阅读,其余请求返回"数据库未就绪"
      const notReady = async () => { throw fail('database_not_ready', 503); };
      window.AM = {
        api: async path => (String(path) === 'policies' ? policies : notReady()),
        auth: { sendCode: notReady, verifyCode: notReady, signInPassword: notReady, setPassword: notReady, signOut: async () => {} }
      };
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
