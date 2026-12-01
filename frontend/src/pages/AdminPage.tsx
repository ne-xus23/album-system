import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageTransition } from '../components/PageTransition';
import { Pagination } from '../components/Pagination';
import { apiRequest, isUnauthorizedError, updateCategory } from '../data/apiClient';
import type { Category, PageResult, User } from '../data/types';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

export interface AdminPageProps {
  readonly className?: string;
}

const USER_PAGE_SIZE = 20;

export const AdminPage: React.FC<Readonly<AdminPageProps>> = ({ className = '' }) => {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [tab, setTab] = useState<'categories' | 'users'>('categories');

  // Categories state
  const [categories, setCategories] = useState<Category[]>([]);
  const [catsLoading, setCatsLoading] = useState(true);
  const [catsError, setCatsError] = useState<string | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Users state
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userKeyword, setUserKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [userTotal, setUserTotal] = useState(0);

  // Confirmation dialog state
  const [pendingDeleteCat, setPendingDeleteCat] = useState<Category | null>(null);
  const [pendingToggleUser, setPendingToggleUser] = useState<User | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // 300ms debounce on user search keyword & reset page to 1
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(userKeyword.trim());
      setUserPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [userKeyword]);

  const loadCategories = useCallback(async () => {
    setCatsLoading(true);
    setCatsError(null);
    try {
      const list = await apiRequest<Category[]>('GET', '/api/admin/categories');
      setCategories(list);
    } catch (e) {
      if (isUnauthorizedError(e)) return;
      const msg = e instanceof Error ? e.message : '加载类别失败';
      setCatsError(msg);
      pushToast(msg, 'error');
    } finally {
      setCatsLoading(false);
    }
  }, [pushToast]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const kwParam = debouncedKeyword ? `keyword=${encodeURIComponent(debouncedKeyword)}&` : '';
      const res = await apiRequest<PageResult<User>>(
        'GET',
        `/api/admin/users?${kwParam}page=${userPage}&size=${USER_PAGE_SIZE}`,
      );
      setUsers([...res.items]);
      setUserTotal(res.total);
    } catch (e) {
      if (isUnauthorizedError(e)) return;
      const msg = e instanceof Error ? e.message : '加载用户失败';
      setUsersError(msg);
      pushToast(msg, 'error');
    } finally {
      setUsersLoading(false);
    }
  }, [debouncedKeyword, userPage, pushToast]);

  useEffect(() => {
    if (!user?.admin) return;
    if (tab === 'categories') void loadCategories();
    else void loadUsers();
  }, [tab, user, loadCategories, loadUsers]);

  if (!user?.admin) {
    return (
      <PageTransition className="mx-auto max-w-xl px-4 py-24 text-center">
        <div className="glass-surface rounded-[26px] p-10">
          <Shield className="mx-auto h-10 w-10 text-accent" />
          <h1 className="mt-4 font-serif text-2xl text-ink">仅管理员可访问</h1>
          <p className="mt-2 text-xs text-muted">请使用管理员账号登录后管理类别与用户。</p>
        </div>
      </PageTransition>
    );
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) {
      pushToast('请输入类别名称', 'error');
      return;
    }
    try {
      await apiRequest<Category>('POST', '/api/admin/categories', { name: trimmed });
      setNewCatName('');
      pushToast('类别已新增', 'success');
      await loadCategories();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        pushToast(err instanceof Error ? err.message : '新增失败', 'error');
      }
    }
  };

  const startEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
  };

  const cancelEditCategory = () => {
    setEditingCatId(null);
    setEditCatName('');
  };

  const handleSaveCategory = async (cat: Category) => {
    const trimmed = editCatName.trim();
    if (!trimmed || trimmed.length > 10) {
      pushToast('类别名需为 1 到 10 个字', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      await updateCategory(cat.id, { name: trimmed, sortNo: cat.sortNo });
      pushToast('类别已更新', 'success');
      cancelEditCategory();
      await loadCategories();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        pushToast(err instanceof Error ? err.message : '更新类别失败', 'error');
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDeleteCategoryAction = async () => {
    if (!pendingDeleteCat) return;
    setConfirmBusy(true);
    try {
      await apiRequest<null>('DELETE', `/api/admin/categories/${pendingDeleteCat.id}`);
      pushToast('类别已删除', 'default');
      if (editingCatId === pendingDeleteCat.id) cancelEditCategory();
      setPendingDeleteCat(null);
      await loadCategories();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        pushToast(err instanceof Error ? err.message : '删除失败', 'error');
      }
    } finally {
      setConfirmBusy(false);
    }
  };

  const confirmToggleUserAction = async () => {
    if (!pendingToggleUser) return;
    const target = pendingToggleUser;
    setConfirmBusy(true);
    try {
      await apiRequest<null>('PUT', `/api/admin/users/${target.id}/status`, {
        status: target.enabled ? 0 : 1,
      });
      pushToast(target.enabled ? `已停用 ${target.nickname}` : `已启用 ${target.nickname}`, 'success');
      setPendingToggleUser(null);
      await loadUsers();
    } catch (err) {
      if (!isUnauthorizedError(err)) {
        pushToast(err instanceof Error ? err.message : '操作失败', 'error');
      }
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <PageTransition className={`mx-auto w-full max-w-[1080px] px-4 pt-9 sm:px-6 lg:px-8 ${className}`}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-medium text-ink">系统管理</h1>
        </div>

        <div className="glass-pill inline-flex rounded-full p-1">
          {[
            { id: 'categories' as const, label: '类别管理', Icon: Tag },
            { id: 'users' as const, label: '用户管理', Icon: Users },
          ].map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative isolate inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium ${
                  active ? 'text-on-accent' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="admin-tab-pill"
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="absolute inset-0 z-0 rounded-full bg-accent"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'categories' ? (
        <div className="space-y-6">
          <form onSubmit={handleAddCategory} className="glass-surface flex flex-wrap items-end gap-3 rounded-[24px] p-5">
            <div className="min-w-[180px] flex-1">
              <label className="mb-1 block text-xs text-muted">新类别名称</label>
              <input
                type="text"
                maxLength={10}
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="例如：夜景、活动（1–10 字）"
                className="w-full rounded-2xl border border-hairline bg-void/70 px-4 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-5 py-2.5 text-xs font-medium text-on-accent hover:brightness-105"
            >
              <Plus className="h-3.5 w-3.5" />
              新增类别
            </button>
          </form>

          {catsLoading ? (
            <div className="glass-surface h-64 animate-pulse rounded-[24px]" />
          ) : catsError ? (
            <div className="glass-surface flex flex-col items-center justify-center rounded-[24px] px-6 py-16 text-center">
              <AlertCircle className="mb-3 h-7 w-7 text-status-danger" />
              <p className="text-sm text-ink">类别列表加载失败</p>
              <p className="mt-1 text-xs text-muted">{catsError}</p>
              <button
                type="button"
                onClick={() => void loadCategories()}
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-on-accent"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重试
              </button>
            </div>
          ) : (
            <div className="glass-surface overflow-x-auto rounded-[24px]">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead className="border-b border-hairline font-mono text-[11px] text-muted uppercase">
                  <tr>
                    <th className="w-20 px-6 py-4">#</th>
                    <th className="px-6 py-4">类别</th>
                    <th className="px-6 py-4">关联相册数</th>
                    <th className="px-6 py-4 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {categories.map((c, index) => {
                    const isEditing = editingCatId === c.id;
                    return (
                      <tr key={c.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-6 py-3.5 font-mono text-xs text-muted tabular-nums">
                          {String(index + 1).padStart(2, '0')}
                        </td>
                        <td className="px-6 py-3.5 font-medium text-ink">
                          {isEditing ? (
                            <input
                              type="text"
                              maxLength={10}
                              value={editCatName}
                              onChange={(e) => setEditCatName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveCategory(c);
                                } else if (e.key === 'Escape') {
                                  cancelEditCategory();
                                }
                              }}
                              autoFocus
                              className="w-40 rounded-xl border border-accent/60 bg-void/80 px-3 py-1.5 text-sm text-ink focus:outline-none"
                            />
                          ) : (
                            c.name
                          )}
                        </td>
                        <td className="px-6 py-3.5 font-mono text-xs text-ink-secondary tabular-nums">
                          {c.albumCount ?? 0}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => void handleSaveCategory(c)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-accent px-3 py-1 text-xs font-medium text-on-accent hover:brightness-105 disabled:opacity-50"
                              >
                                <Check className="h-3 w-3" />
                                {savingEdit ? '保存中…' : '保存'}
                              </button>
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={cancelEditCategory}
                                className="glass-pill inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs text-ink-secondary hover:text-ink"
                              >
                                <X className="h-3 w-3" />
                                取消
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditCategory(c)}
                                className="glass-pill inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs text-ink-secondary hover:border-accent/50 hover:text-accent"
                              >
                                <Pencil className="h-3 w-3" />
                                编辑
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteCat(c)}
                                className="glass-pill inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs text-status-danger hover:border-status-danger/50"
                              >
                                <Trash2 className="h-3 w-3" />
                                删除
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="glass-pill flex w-full max-w-md items-center gap-2 rounded-full px-4 py-2">
              <Search className="h-4 w-4 text-muted" />
              <input
                type="text"
                value={userKeyword}
                onChange={(e) => setUserKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setDebouncedKeyword(userKeyword.trim());
                    setUserPage(1);
                  }
                }}
                placeholder="按昵称或邮箱搜索用户…"
                className="flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
              />
              {userKeyword && (
                <button
                  type="button"
                  onClick={() => setUserKeyword('')}
                  aria-label="清空搜索"
                  className="cursor-pointer text-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {!usersError && (
              <span className="font-mono text-xs text-muted tabular-nums">共 {userTotal} 位用户</span>
            )}
          </div>

          {usersLoading ? (
            <div className="glass-surface h-64 animate-pulse rounded-[24px]" />
          ) : usersError ? (
            <div className="glass-surface flex flex-col items-center justify-center rounded-[24px] px-6 py-16 text-center">
              <AlertCircle className="mb-3 h-7 w-7 text-status-danger" />
              <p className="text-sm text-ink">用户列表加载失败</p>
              <p className="mt-1 text-xs text-muted">{usersError}</p>
              <button
                type="button"
                onClick={() => void loadUsers()}
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-on-accent"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重试
              </button>
            </div>
          ) : (
            <>
              <div className="glass-surface overflow-x-auto rounded-[24px]">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="border-b border-hairline font-mono text-[11px] text-muted uppercase">
                    <tr>
                      <th className="px-6 py-4">昵称</th>
                      <th className="px-6 py-4">邮箱</th>
                      <th className="px-6 py-4">角色</th>
                      <th className="px-6 py-4">状态</th>
                      <th className="px-6 py-4 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-xs text-muted">
                          未找到匹配的用户
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.id} className="transition-colors hover:bg-white/[0.02]">
                          <td className="px-6 py-4 font-medium text-ink">{u.nickname}</td>
                          <td className="px-6 py-4 font-mono text-xs text-ink-secondary">{u.email}</td>
                          <td className="px-6 py-4 text-xs text-muted">{u.admin ? '管理员' : '普通用户'}</td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[11px] ${
                                u.enabled
                                  ? 'bg-status-public/15 text-status-public'
                                  : 'bg-status-danger/15 text-status-danger'
                              }`}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                              {u.enabled ? '正常' : '已停用'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            {!u.admin && (
                              <button
                                type="button"
                                onClick={() => setPendingToggleUser(u)}
                                className={`glass-pill cursor-pointer rounded-full px-3.5 py-1 text-xs transition-colors ${
                                  u.enabled
                                    ? 'text-status-danger hover:border-status-danger/50'
                                    : 'text-ink-secondary hover:border-accent/45 hover:text-accent'
                                }`}
                              >
                                {u.enabled ? '停用' : '启用'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={userPage}
                size={USER_PAGE_SIZE}
                total={userTotal}
                onChange={setUserPage}
              />
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={pendingDeleteCat !== null}
        title={`删除类别「${pendingDeleteCat?.name ?? ''}」？`}
        description="删除后无法恢复；若仍有相册使用该类别，服务端将拒绝删除。"
        confirmLabel="确认删除"
        tone="danger"
        loading={confirmBusy}
        onConfirm={confirmDeleteCategoryAction}
        onCancel={() => setPendingDeleteCat(null)}
      />

      <ConfirmDialog
        open={pendingToggleUser !== null}
        title={
          pendingToggleUser?.enabled
            ? `停用用户「${pendingToggleUser.nickname}」？`
            : `启用用户「${pendingToggleUser?.nickname ?? ''}」？`
        }
        description={
          pendingToggleUser?.enabled
            ? '停用后该用户无法继续使用系统，已登录会话将在下一次请求时强制退出。'
            : '启用后该用户可恢复正常登录与浏览。'
        }
        confirmLabel={pendingToggleUser?.enabled ? '确认停用' : '确认启用'}
        tone={pendingToggleUser?.enabled ? 'danger' : 'accent'}
        loading={confirmBusy}
        onConfirm={confirmToggleUserAction}
        onCancel={() => setPendingToggleUser(null)}
      />
    </PageTransition>
  );
};
