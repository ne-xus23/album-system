import type { Album, Category, CommentItem, PageResult, Photo, UploadResult, User } from './types';

export const BRAND_META = {
  name: '拾光相册',
  subtitle: '电子相册系统',
  tagline: '电子相册系统',
  heroQuote: '照片放着不动，过几年才看得出分量。',
  heroSub: '按相册归档、按上传时间排序，支持公开分享与评论，三层点下去就到原图。',
  version: 'v2.1',
  footerNote: '支持「仅自己可见」与「公开可见」两档权限',
  demoAccounts: [
    { label: '管理员账号', email: 'admin@shiguang.local', pwd: 'admin123' },
    { label: '普通演示号（小毛）', email: 'test@a.com', pwd: '123456' },
  ],
  loginPreviewPhotos: [
    { src: 'img/lake.jpg', title: '山海之间', subtitle: '旅行 · 湖边日落' },
    { src: 'img/sakura.jpg', title: '樱花季', subtitle: '风景 · 校园春色' },
    { src: 'img/magnolia.jpg', title: '白玉兰', subtitle: '风景 · 春日记录' },
  ],
} as const;

/* ================= LocalStorage Demo Engine (26 endpoints) ================= */

interface StoredUser {
  id: number;
  email: string;
  nickname: string;
  pwd: string;
  role: number;
  status: number;
  createdAt: string;
}

interface StoredAlbum {
  id: number;
  ownerId: number;
  name: string;
  categoryId: number | null;
  coverPhotoId: number | null;
  photoCount: number;
  visibility: 0 | 1;
  status: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredPhoto {
  id: number;
  albumId: number;
  ownerId: number;
  url: string;
  thumbUrl: string;
  originalName: string;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: string;
  status: number;
  deletedAt: string | null;
  dataUrl: string | null;
}

interface StoredComment {
  id: number;
  photoId: number;
  userId: number;
  parentId: number | null;
  content: string;
  createdAt: string;
}

interface DemoDb {
  session: number | null;
  categories: Category[];
  users: StoredUser[];
  albums: StoredAlbum[];
  photos: StoredPhoto[];
  comments: StoredComment[];
}

const STORAGE_KEY = 'shiguang.demo.v1';
let dbCache: DemoDb | null = null;

interface ForgotCodeEntry {
  code: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const forgotCodes = new Map<string, ForgotCodeEntry>();

class MockApiError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function stamp(d = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function nextId<T extends { id: number }>(list: readonly T[]): number {
  return list.reduce((m, x) => (x.id > m ? x.id : m), 0) + 1;
}

function mkPhoto(
  id: number,
  albumId: number,
  ownerId: number,
  file: string,
  width: number,
  height: number,
  sizeBytes: number,
  createdAt: string,
  displayName?: string,
): StoredPhoto {
  return {
    id,
    albumId,
    ownerId,
    url: `img/${file}`,
    thumbUrl: `img/${file}`,
    originalName: displayName ?? file,
    sizeBytes,
    width,
    height,
    createdAt,
    status: 0,
    deletedAt: null,
    dataUrl: null,
  };
}

function createSeed(): DemoDb {
  return {
    session: null,
    categories: [
      { id: 1, name: '风景', sortNo: 1, createdAt: '2026-11-01 09:00' },
      { id: 2, name: '人像', sortNo: 2, createdAt: '2026-11-01 09:01' },
      { id: 3, name: '校园', sortNo: 3, createdAt: '2026-11-01 09:02' },
      { id: 4, name: '旅行', sortNo: 4, createdAt: '2026-11-01 09:03' },
    ],
    users: [
      {
        id: 1,
        email: 'admin@shiguang.local',
        nickname: '管理员',
        pwd: 'admin123',
        role: 1,
        status: 1,
        createdAt: '2026-11-01 09:00',
      },
      {
        id: 2,
        email: 'test@a.com',
        nickname: '小毛',
        pwd: '123456',
        role: 0,
        status: 1,
        createdAt: '2026-11-02 14:20',
      },
    ],
    albums: [
      {
        id: 3,
        ownerId: 1,
        name: '山海之间',
        categoryId: 4,
        coverPhotoId: 7,
        photoCount: 2,
        visibility: 1,
        status: 0,
        createdAt: '2026-11-27 21:23',
        updatedAt: '2026-11-27 21:23',
      },
      {
        id: 2,
        ownerId: 1,
        name: '校园的秋天',
        categoryId: 3,
        coverPhotoId: 4,
        photoCount: 3,
        visibility: 1,
        status: 0,
        createdAt: '2026-11-20 10:12',
        updatedAt: '2026-11-20 10:12',
      },
      {
        id: 1,
        ownerId: 2,
        name: '樱花季',
        categoryId: 1,
        coverPhotoId: 1,
        photoCount: 3,
        visibility: 1,
        status: 0,
        createdAt: '2026-11-18 18:40',
        updatedAt: '2026-11-18 18:40',
      },
    ],
    photos: [
      mkPhoto(1, 1, 2, 'sakura.jpg', 1350, 890, 298000, '2026-11-18 18:40', '随园春日樱花.jpg'),
      mkPhoto(2, 1, 2, 'magnolia.jpg', 1080, 716, 108000, '2026-11-18 18:39', '玉兰初绽.jpg'),
      mkPhoto(3, 1, 2, 'plum.jpg', 1347, 901, 175000, '2026-11-18 18:38', '早春腊梅.jpg'),
      mkPhoto(4, 2, 1, 'campus.jpg', 1400, 933, 370000, '2026-11-20 10:12', '校园林荫道.jpg'),
      mkPhoto(5, 2, 1, 'hall.jpg', 1347, 901, 270000, '2026-11-20 10:10', '百年礼堂.jpg'),
      mkPhoto(6, 2, 1, 'ding.jpg', 933, 692, 87000, '2026-11-20 10:08', '校园铜鼎.jpg'),
      mkPhoto(7, 3, 1, 'lake.jpg', 1386, 924, 244000, '2026-11-27 21:23', '湖畔微风.jpg'),
      mkPhoto(8, 3, 1, 'banner.jpg', 1400, 723, 197000, '2026-11-27 21:18', '傍晚光影.jpg'),
      {
        ...mkPhoto(9, 2, 1, 'plum.jpg', 1347, 901, 175000, '2026-11-19 16:05', '早春腊梅.jpg'),
        status: 1,
        deletedAt: stamp(new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)),
      },
      {
        ...mkPhoto(10, 1, 2, 'campus.jpg', 1400, 933, 370000, '2026-11-17 11:30', '校园林荫道.jpg'),
        status: 1,
        deletedAt: stamp(new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)),
      },
    ],
    comments: [
      {
        id: 1,
        photoId: 7,
        userId: 2,
        parentId: null,
        content: '湖面把晚霞的金色倒影收得很干净，氛围感绝了。',
        createdAt: '2026-11-27 21:35',
      },
      {
        id: 2,
        photoId: 7,
        userId: 1,
        parentId: 1,
        content: '当时太阳刚好落到云层缝隙里，特意压了一档曝光留住高光。',
        createdAt: '2026-11-27 21:42',
      },
      {
        id: 3,
        photoId: 1,
        userId: 2,
        parentId: null,
        content: '今年这棵树开得比去年早，三月中就满了。',
        createdAt: '2026-11-18 18:52',
      },
      {
        id: 4,
        photoId: 1,
        userId: 1,
        parentId: 3,
        content: '光线压得不错，飞檐和春花虚实刚好。',
        createdAt: '2026-11-18 19:01',
      },
    ],
  };
}

function loadDb(): DemoDb {
  if (dbCache) return dbCache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    dbCache = raw ? (JSON.parse(raw) as DemoDb) : null;
  } catch {
    dbCache = null;
  }
  if (!dbCache || !dbCache.users?.length) {
    dbCache = createSeed();
    saveDb();
  }
  return dbCache;
}

function saveDb(): boolean {
  if (!dbCache) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dbCache));
    return true;
  } catch {
    return false;
  }
}

function toUserView(u: StoredUser): User {
  return {
    id: u.id,
    email: u.email,
    nickname: u.nickname,
    avatarKey: null,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt,
    admin: u.role === 1,
    enabled: u.status === 1,
  };
}

function toAlbumView(db: DemoDb, a: StoredAlbum, uid: number): Album {
  const cat = db.categories.find((c) => c.id === a.categoryId);
  const owner = db.users.find((u) => u.id === a.ownerId);
  const manualCover = a.coverPhotoId
    ? db.photos.find((p) => p.id === a.coverPhotoId && p.status === 0 && p.albumId === a.id)
    : undefined;
  const displayCover = manualCover ?? db.photos.find((p) => p.albumId === a.id && p.status === 0);
  const coverUrl = displayCover ? displayCover.dataUrl || displayCover.thumbUrl || displayCover.url : null;
  return {
    id: a.id,
    name: a.name,
    categoryId: a.categoryId,
    categoryName: cat ? cat.name : null,
    photoCount: a.status === 0 ? a.photoCount : 0,
    visibility: a.visibility ? 1 : 0,
    ownerId: a.ownerId,
    ownerNickname: owner ? owner.nickname : '已注销',
    mine: a.ownerId === uid,
    coverPhotoId: manualCover ? manualCover.id : null,
    coverUrl,
    updatedAt: a.updatedAt,
  };
}

function toPhotoView(db: DemoDb, p: StoredPhoto, uid: number, withNeighbors = false): Photo {
  const album = db.albums.find((a) => a.id === p.albumId);
  const owner = db.users.find((u) => u.id === p.ownerId);
  const url = p.dataUrl || p.url;
  let prevId: number | null = null;
  let nextId: number | null = null;
  let albumIndex: number | null = null;
  let albumTotal: number | null = null;
  if (withNeighbors && album) {
    const list = db.photos
      .filter((x) => x.albumId === album.id && x.status === 0)
      .sort((x, y) => (x.createdAt === y.createdAt ? y.id - x.id : x.createdAt < y.createdAt ? 1 : -1));
    const idx = list.findIndex((x) => x.id === p.id);
    albumTotal = list.length;
    if (idx >= 0) {
      albumIndex = idx + 1;
      if (idx > 0) prevId = list[idx - 1].id;
      if (idx < list.length - 1) nextId = list[idx + 1].id;
    }
  }
  return {
    id: p.id,
    albumId: p.albumId,
    albumName: album ? album.name : null,
    url,
    thumbUrl: url,
    originalName: p.originalName,
    sizeBytes: p.sizeBytes,
    width: p.width,
    height: p.height,
    shotAt: null,
    createdAt: p.createdAt,
    deletedAt: p.deletedAt,
    ownerNickname: owner ? owner.nickname : '',
    mine: p.ownerId === uid,
    status: p.status,
    commentCount: db.comments.filter((c) => c.photoId === p.id).length,
    prevId,
    nextId,
    albumIndex,
    albumTotal,
  };
}

function toCommentView(db: DemoDb, c: StoredComment): CommentItem {
  const u = db.users.find((x) => x.id === c.userId);
  return {
    id: c.id,
    photoId: c.photoId,
    userId: c.userId,
    parentId: c.parentId,
    content: c.content,
    nickname: u ? u.nickname : '已注销',
    avatarUrl: null,
    createdAt: c.createdAt,
  };
}

function paginate<T>(list: readonly T[], q: Record<string, string>): PageResult<T> {
  const p = Math.max(1, Number(q.page) || 1);
  const s = Math.min(Math.max(1, Number(q.size) || 24), 100);
  return {
    items: list.slice((p - 1) * s, p * s),
    total: list.length,
    page: p,
    size: s,
  };
}

function parseUrl(url: string): { path: string; q: Record<string, string> } {
  const qi = url.indexOf('?');
  const path = qi < 0 ? url : url.slice(0, qi);
  const q: Record<string, string> = {};
  if (qi >= 0) {
    for (const kv of url.slice(qi + 1).split('&')) {
      if (!kv) continue;
      const idx = kv.indexOf('=');
      const k = idx < 0 ? kv : kv.slice(0, idx);
      const v = idx < 0 ? '' : kv.slice(idx + 1);
      q[decodeURIComponent(k)] = decodeURIComponent(v);
    }
  }
  return { path, q };
}

function requireMe(db: DemoDb): StoredUser {
  if (!db.session) throw new MockApiError(401, '请先登录');
  const u = db.users.find((x) => x.id === db.session);
  if (!u) {
    db.session = null;
    saveDb();
    throw new MockApiError(401, '请先登录');
  }
  if (u.status !== 1) {
    db.session = null;
    saveDb();
    throw new MockApiError(401, '账号已被停用，请联系管理员');
  }
  return u;
}

function requireAdmin(db: DemoDb): StoredUser {
  const u = requireMe(db);
  if (u.role !== 1) throw new MockApiError(403, '只有管理员能进入这里');
  return u;
}

function compressFile(file: File): Promise<{ dataUrl: string; width: number; height: number; size: number }> {
  return new Promise((resolve, reject) => {
    const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
    if (!['jpg', 'jpeg', 'png', 'gif'].includes(ext) || !/^image\/(jpeg|png|gif)$/.test(file.type)) {
      reject(new Error('只支持 jpg / jpeg / png / gif 图片'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('不是有效的图片文件'));
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        cv.getContext('2d')?.drawImage(img, 0, 0, w, h);
        const dataUrl = cv.toDataURL('image/jpeg', 0.78);
        resolve({
          dataUrl,
          width: img.width,
          height: img.height,
          size: Math.round(dataUrl.length * 0.75),
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function handleMockRequest<T>(method: string, url: string, body?: Record<string, unknown>): Promise<T> {
  const db = loadDb();
  const { path, q } = parseUrl(url);
  const b = body ?? {};

  if (path === '/api/auth/login' && method === 'POST') {
    const email = String(b.email ?? '').trim().toLowerCase();
    const user = db.users.find((x) => x.email.toLowerCase() === email);
    if (!user || user.pwd !== b.password) throw new MockApiError(400, '邮箱或密码不对');
    if (user.status !== 1) throw new MockApiError(403, '这个账号已被停用');
    db.session = user.id;
    saveDb();
    return toUserView(user) as T;
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const email = String(b.email ?? '').trim();
    const nickname = String(b.nickname ?? '').trim();
    const password = String(b.password ?? '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new MockApiError(400, '邮箱格式不对');
    if (db.users.some((x) => x.email.toLowerCase() === email.toLowerCase())) {
      throw new MockApiError(409, '这个邮箱已经注册过了');
    }
    if (nickname.length < 2 || nickname.length > 20) throw new MockApiError(400, '昵称写 2 到 20 个字');
    if (password.length < 6 || password.length > 32) throw new MockApiError(400, '密码 6 到 32 位');
    const nu: StoredUser = {
      id: nextId(db.users),
      email,
      nickname,
      pwd: password,
      role: 0,
      status: 1,
      createdAt: stamp(),
    };
    db.users.push(nu);
    db.session = nu.id;
    saveDb();
    return toUserView(nu) as T;
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    db.session = null;
    saveDb();
    return null as T;
  }

  if (path === '/api/auth/me' && method === 'GET') {
    return toUserView(requireMe(db)) as T;
  }

  if (path === '/api/auth/profile' && method === 'PUT') {
    const u = requireMe(db);
    const nick = String(b.nickname ?? '').trim();
    if (nick.length < 2 || nick.length > 20) throw new MockApiError(400, '昵称写 2 到 20 个字');
    u.nickname = nick;
    saveDb();
    return toUserView(u) as T;
  }

  if (path === '/api/auth/password' && method === 'PUT') {
    const u = requireMe(db);
    if (u.pwd !== b.oldPassword) throw new MockApiError(400, '原密码不对');
    const np = String(b.newPassword ?? '');
    if (np.length < 6 || np.length > 32) throw new MockApiError(400, '新密码 6 到 32 位');
    u.pwd = np;
    saveDb();
    return null as T;
  }

  if (path === '/api/auth/forgot/code' && method === 'POST') {
    const email = String(b.email ?? '').trim().toLowerCase();
    const fu = db.users.find((x) => x.email.toLowerCase() === email);
    if (fu && fu.role !== 1) {
      const now = Date.now();
      const existing = forgotCodes.get(email);
      let entry: ForgotCodeEntry;
      if (existing && existing.expiresAt > now && now - existing.lastSentAt < 60_000) {
        entry = existing;
      } else {
        const code = String(Math.floor(100000 + Math.random() * 900000));
        entry = {
          code,
          expiresAt: now + 10 * 60 * 1000,
          lastSentAt: now,
          attempts: 0,
        };
        forgotCodes.set(email, entry);
      }
      console.warn(`[模拟邮件] ${fu.email} 验证码 ${entry.code}`);
    }
    return null as T;
  }

  if (path === '/api/auth/forgot' && method === 'POST') {
    const email = String(b.email ?? '').trim().toLowerCase();
    const code = String(b.code ?? '').trim();
    const np = String(b.newPassword ?? '');
    if (np.length < 6 || np.length > 32) throw new MockApiError(400, '密码写 6 到 32 位');
    const fu = db.users.find((x) => x.email.toLowerCase() === email);
    const entry = forgotCodes.get(email);
    const now = Date.now();
    if (!fu || fu.role === 1 || !entry || entry.expiresAt <= now || entry.attempts >= 5) {
      throw new MockApiError(400, '验证码不正确或已过期');
    }
    if (!code || entry.code !== code) {
      entry.attempts += 1;
      if (entry.attempts >= 5) forgotCodes.delete(email);
      throw new MockApiError(400, '验证码不正确或已过期');
    }
    forgotCodes.delete(email);
    fu.pwd = np;
    saveDb();
    return null as T;
  }

  if (path === '/api/albums' && method === 'GET') {
    const uid = requireMe(db).id;
    return db.albums
      .filter((a) => a.ownerId === uid && a.status === 0)
      .sort((a, b2) => (a.updatedAt < b2.updatedAt ? 1 : -1))
      .map((a) => toAlbumView(db, a, uid)) as T;
  }

  if (path === '/api/albums/public' && method === 'GET') {
    const uid = requireMe(db).id;
    const catFilter = q.categoryId ? Number(q.categoryId) : null;
    return db.albums
      .filter((a) => a.status === 0 && a.visibility === 1 && (catFilter == null || a.categoryId === catFilter))
      .sort((a, b2) => (a.updatedAt < b2.updatedAt ? 1 : -1))
      .map((a) => toAlbumView(db, a, uid)) as T;
  }

  if (path === '/api/albums' && method === 'POST') {
    const uid = requireMe(db).id;
    const name = String(b.name ?? '').trim();
    if (!name) throw new MockApiError(400, '相册名不能为空');
    if (name.length > 30) throw new MockApiError(400, '相册名最多 30 个字');
    const vis = b.visibility == null ? 0 : (Number(b.visibility) as 0 | 1);
    const na: StoredAlbum = {
      id: nextId(db.albums),
      ownerId: uid,
      name,
      categoryId: b.categoryId == null || b.categoryId === '' ? null : Number(b.categoryId),
      coverPhotoId: null,
      photoCount: 0,
      visibility: vis === 1 ? 1 : 0,
      status: 0,
      createdAt: stamp(),
      updatedAt: stamp(),
    };
    db.albums.push(na);
    saveDb();
    return toAlbumView(db, na, uid) as T;
  }

  let m = path.match(/^\/api\/albums\/(\d+)$/);
  if (m) {
    const aid = Number(m[1]);
    const uid = requireMe(db).id;
    const al = db.albums.find((x) => x.id === aid && x.status === 0);
    if (!al) throw new MockApiError(404, '相册不存在');
    if (method === 'GET') {
      if (al.ownerId !== uid && al.visibility !== 1) throw new MockApiError(403, '这本相册未公开');
      return toAlbumView(db, al, uid) as T;
    }
    if (al.ownerId !== uid) throw new MockApiError(403, '这不是你的相册');
    if (method === 'PUT') {
      const nn = String(b.name ?? '').trim();
      if (!nn) throw new MockApiError(400, '相册名不能为空');
      al.name = nn;
      al.categoryId = b.categoryId == null || b.categoryId === '' ? null : Number(b.categoryId);
      if (b.visibility != null) al.visibility = Number(b.visibility) === 1 ? 1 : 0;
      al.updatedAt = stamp();
      saveDb();
      return toAlbumView(db, al, uid) as T;
    }
    if (method === 'DELETE') {
      al.status = 1;
      al.coverPhotoId = null;
      const now = stamp();
      db.photos.forEach((p) => {
        if (p.albumId === al.id && p.status === 0) {
          p.status = 1;
          p.deletedAt = now;
        }
      });
      al.photoCount = 0;
      al.updatedAt = now;
      saveDb();
      return null as T;
    }
  }

  m = path.match(/^\/api\/albums\/(\d+)\/cover$/);
  if (m && (method === 'PUT' || method === 'DELETE')) {
    const aid = Number(m[1]);
    const uid = requireMe(db).id;
    const al = db.albums.find((x) => x.id === aid && x.status === 0);
    if (!al) throw new MockApiError(404, '相册不存在');
    if (al.ownerId !== uid) throw new MockApiError(403, '这不是你的相册');
    al.coverPhotoId = method === 'DELETE' ? null : b.photoId != null ? Number(b.photoId) : null;
    al.updatedAt = stamp();
    saveDb();
    return null as T;
  }

  m = path.match(/^\/api\/albums\/(\d+)\/photos$/);
  if (m && method === 'GET') {
    const aid = Number(m[1]);
    const uid = requireMe(db).id;
    const al = db.albums.find((x) => x.id === aid && x.status === 0);
    if (!al) throw new MockApiError(404, '相册不存在');
    if (al.ownerId !== uid && al.visibility !== 1) throw new MockApiError(403, '这本相册未公开');
    const list = db.photos
      .filter((p) => p.albumId === aid && p.status === 0)
      .sort((a, b2) => (a.createdAt === b2.createdAt ? b2.id - a.id : a.createdAt < b2.createdAt ? 1 : -1))
      .map((p) => toPhotoView(db, p, uid, false));
    return paginate(list, q) as T;
  }

  m = path.match(/^\/api\/photos\/(\d+)$/);
  if (m) {
    const pid = Number(m[1]);
    const uid = requireMe(db).id;
    const p = db.photos.find((x) => x.id === pid);
    if (!p) throw new MockApiError(404, '照片不存在');
    if (method === 'GET') {
      if (p.status !== 0) throw new MockApiError(404, '照片已移入回收站');
      const al = db.albums.find((x) => x.id === p.albumId && x.status === 0);
      if (!al) throw new MockApiError(404, '所属相册不存在');
      if (al.ownerId !== uid && al.visibility !== 1) throw new MockApiError(403, '无权查看这张照片');
      return toPhotoView(db, p, uid, true) as T;
    }
    if (method === 'DELETE') {
      if (p.ownerId !== uid) throw new MockApiError(403, '这不是你的照片');
      p.status = 1;
      p.deletedAt = stamp();
      const al = db.albums.find((a) => a.id === p.albumId);
      if (al) {
        al.photoCount = Math.max(0, al.photoCount - 1);
        if (al.coverPhotoId === p.id) {
          const next = db.photos.find((x) => x.albumId === al.id && x.status === 0);
          al.coverPhotoId = next ? next.id : null;
        }
        al.updatedAt = stamp();
      }
      saveDb();
      return null as T;
    }
  }

  m = path.match(/^\/api\/photos\/(\d+)\/restore$/);
  if (m && method === 'POST') {
    const uid = requireMe(db).id;
    const p = db.photos.find((x) => x.id === Number(m![1]));
    if (!p) throw new MockApiError(404, '照片不存在');
    if (p.ownerId !== uid) throw new MockApiError(403, '这不是你的照片');
    p.status = 0;
    p.deletedAt = null;
    const al = db.albums.find((a) => a.id === p.albumId);
    if (al) {
      if (al.status === 1) al.status = 0;
      al.photoCount += 1;
      al.updatedAt = stamp();
    }
    saveDb();
    return null as T;
  }

  m = path.match(/^\/api\/photos\/(\d+)\/purge$/);
  if (m && method === 'DELETE') {
    const uid = requireMe(db).id;
    const pid = Number(m[1]);
    const p = db.photos.find((x) => x.id === pid);
    if (!p) throw new MockApiError(404, '照片不存在');
    if (p.ownerId !== uid) throw new MockApiError(403, '这不是你的照片');
    db.photos = db.photos.filter((x) => x.id !== pid);
    db.comments = db.comments.filter((c) => c.photoId !== pid);
    saveDb();
    return null as T;
  }

  if (path === '/api/recycle' && method === 'GET') {
    const uid = requireMe(db).id;
    const list = db.photos
      .filter((p) => p.ownerId === uid && p.status === 1)
      .sort((a, b2) => ((a.deletedAt ?? '') < (b2.deletedAt ?? '') ? 1 : -1))
      .map((p) => toPhotoView(db, p, uid, false));
    return paginate(list, q) as T;
  }

  m = path.match(/^\/api\/photos\/(\d+)\/comments$/);
  if (m) {
    const pid = Number(m[1]);
    const uid = requireMe(db).id;
    if (method === 'GET') {
      return db.comments
        .filter((c) => c.photoId === pid)
        .sort((a, b2) => (a.createdAt === b2.createdAt ? a.id - b2.id : a.createdAt < b2.createdAt ? -1 : 1))
        .map((c) => toCommentView(db, c)) as T;
    }
    if (method === 'POST') {
      const content = String(b.content ?? '').trim();
      if (!content) throw new MockApiError(400, '评论不能为空');
      if (content.length > 500) throw new MockApiError(400, '评论最多 500 字');
      const parentId = b.parentId == null ? null : Number(b.parentId);
      const nc: StoredComment = {
        id: nextId(db.comments),
        photoId: pid,
        userId: uid,
        parentId,
        content,
        createdAt: stamp(),
      };
      db.comments.push(nc);
      saveDb();
      return toCommentView(db, nc) as T;
    }
  }

  m = path.match(/^\/api\/comments\/(\d+)$/);
  if (m && method === 'DELETE') {
    const cid = Number(m[1]);
    const u = requireMe(db);
    const cm = db.comments.find((c) => c.id === cid);
    if (!cm) throw new MockApiError(404, '评论不存在');
    const ph = db.photos.find((p) => p.id === cm.photoId);
    if (cm.userId !== u.id && u.role !== 1 && ph?.ownerId !== u.id) {
      throw new MockApiError(403, '无权删除这条评论');
    }
    db.comments = db.comments.filter((c) => c.id !== cid && c.parentId !== cid);
    saveDb();
    return null as T;
  }

  if (path === '/api/categories' && method === 'GET') {
    requireMe(db);
    return [...db.categories].sort((a, b2) => a.sortNo - b2.sortNo || a.id - b2.id) as T;
  }

  if (path === '/api/admin/categories' && method === 'GET') {
    requireAdmin(db);
    return [...db.categories]
      .sort((a, b2) => a.sortNo - b2.sortNo || a.id - b2.id)
      .map((c) => ({
        ...c,
        albumCount: db.albums.filter((a) => a.categoryId === c.id && a.status === 0).length,
      })) as T;
  }

  if (path === '/api/admin/categories' && method === 'POST') {
    requireAdmin(db);
    const name = String(b.name ?? '').trim();
    if (!name || name.length > 10) throw new MockApiError(400, '类别名写 1 到 10 个字');
    if (db.categories.some((c) => c.name === name)) throw new MockApiError(409, '这个类别已经存在');
    const maxSort = db.categories.reduce((m, c) => Math.max(m, c.sortNo), 0);
    const hasSort = b.sortNo != null && String(b.sortNo).trim() !== '' && Number.isFinite(Number(b.sortNo));
    const ncat: Category = {
      id: nextId(db.categories),
      name,
      sortNo: hasSort ? Math.trunc(Number(b.sortNo)) : maxSort + 1,
      createdAt: stamp(),
    };
    db.categories.push(ncat);
    saveDb();
    return ncat as T;
  }

  m = path.match(/^\/api\/admin\/categories\/(\d+)$/);
  if (m) {
    requireAdmin(db);
    const cid = Number(m[1]);
    const idx = db.categories.findIndex((c) => c.id === cid);
    if (idx < 0) throw new MockApiError(404, '类别不存在');
    if (method === 'PUT') {
      const name = String(b.name ?? '').trim();
      if (!name || name.length > 10) throw new MockApiError(400, '类别名写 1 到 10 个字');
      if (db.categories.some((c) => c.id !== cid && c.name === name)) {
        throw new MockApiError(409, '这个类别已经存在');
      }
      const nextSort =
        b.sortNo === null || b.sortNo === undefined || b.sortNo === ''
          ? db.categories[idx].sortNo
          : Number(b.sortNo);
      const updated: Category = {
        ...db.categories[idx],
        name,
        sortNo: Number.isFinite(nextSort) ? nextSort : db.categories[idx].sortNo,
      };
      db.categories[idx] = updated;
      saveDb();
      return updated as T;
    }
    if (method === 'DELETE') {
      const used = db.albums.filter((a) => a.categoryId === cid && a.status === 0).length;
      if (used > 0) throw new MockApiError(400, `还有 ${used} 本相册使用该类别，无法删除`);
      db.categories.splice(idx, 1);
      saveDb();
      return null as T;
    }
  }

  if (path === '/api/admin/users' && method === 'GET') {
    requireAdmin(db);
    const kw = String(q.keyword ?? '').trim().toLowerCase();
    let list = [...db.users].sort((a, b2) => a.id - b2.id);
    if (kw) {
      list = list.filter((x) => x.email.toLowerCase().includes(kw) || x.nickname.toLowerCase().includes(kw));
    }
    return paginate(list.map(toUserView), q) as T;
  }

  m = path.match(/^\/api\/admin\/users\/(\d+)\/status$/);
  if (m && method === 'PUT') {
    const adm = requireAdmin(db);
    const tid = Number(m[1]);
    const tu = db.users.find((x) => x.id === tid);
    if (!tu) throw new MockApiError(404, '用户不存在');
    if (tu.role === 1 || tu.id === adm.id) throw new MockApiError(400, '不能修改管理员账号状态');
    tu.status = Number(b.status) === 0 ? 0 : 1;
    saveDb();
    return null as T;
  }

  throw new MockApiError(404, `未匹配接口：${method} ${path}`);
}

export async function handleMockUpload(
  albumId: number,
  files: readonly File[],
  onProgress?: (pct: number) => void,
): Promise<UploadResult> {
  const db = loadDb();
  const uid = requireMe(db).id;
  const album = db.albums.find((a) => a.id === albumId && a.status === 0);
  if (!album) throw new MockApiError(404, '相册不存在');
  if (album.ownerId !== uid) throw new MockApiError(403, '这不是你的相册');

  const okNames: string[] = [];
  const failures: { name: string; reason: string }[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    onProgress?.(Math.round(((i + 0.4) / files.length) * 100));
    if (f.size > 10 * 1024 * 1024) {
      failures.push({ name: f.name, reason: '单张超过 10 MB' });
      continue;
    }
    try {
      const got = await compressFile(f);
      const np: StoredPhoto = {
        id: nextId(db.photos),
        albumId: album.id,
        ownerId: uid,
        url: '',
        thumbUrl: '',
        originalName: f.name,
        sizeBytes: got.size,
        width: got.width,
        height: got.height,
        createdAt: stamp(),
        status: 0,
        deletedAt: null,
        dataUrl: got.dataUrl,
      };
      db.photos.push(np);
      if (!saveDb()) {
        db.photos.pop();
        throw new Error('演示版浏览器存储空间已满，请先清空回收站');
      }
      if (!album.coverPhotoId) album.coverPhotoId = np.id;
      album.photoCount += 1;
      album.updatedAt = stamp();
      saveDb();
      okNames.push(f.name);
    } catch (e) {
      failures.push({ name: f.name, reason: e instanceof Error ? e.message : '处理失败' });
    }
  }

  onProgress?.(100);
  return { success: okNames.length, failed: failures.length, okNames, failures };
}
