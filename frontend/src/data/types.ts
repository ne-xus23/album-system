export interface User {
  readonly id: number;
  readonly email: string;
  readonly nickname: string;
  readonly avatarKey?: string | null;
  readonly role: number;
  readonly status: number;
  readonly createdAt: string;
  readonly admin: boolean;
  readonly enabled: boolean;
}

export interface Category {
  readonly id: number;
  readonly name: string;
  readonly sortNo: number;
  readonly createdAt: string;
  readonly albumCount?: number;
}

export interface Album {
  readonly id: number;
  readonly name: string;
  readonly categoryId: number | null;
  readonly categoryName: string | null;
  readonly photoCount: number;
  readonly visibility: 0 | 1;
  readonly ownerId: number;
  readonly ownerNickname: string;
  readonly mine: boolean;
  readonly coverPhotoId: number | null;
  readonly coverUrl: string | null;
  readonly updatedAt: string;
}

export interface Photo {
  readonly id: number;
  readonly albumId: number;
  readonly albumName: string | null;
  readonly url: string;
  readonly thumbUrl: string;
  readonly originalName: string;
  readonly sizeBytes: number;
  readonly width: number;
  readonly height: number;
  readonly shotAt?: string | null;
  readonly createdAt: string;
  readonly deletedAt?: string | null;
  readonly ownerNickname: string;
  readonly mine: boolean;
  readonly status: number;
  readonly commentCount: number;
  readonly prevId?: number | null;
  readonly nextId?: number | null;
  readonly albumIndex?: number | null;
  readonly albumTotal?: number | null;
}

export interface CommentItem {
  readonly id: number;
  readonly photoId: number;
  readonly userId: number;
  readonly parentId: number | null;
  readonly content: string;
  readonly nickname: string;
  readonly avatarUrl?: string | null;
  readonly createdAt: string;
}

export interface PageResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly size: number;
}

export interface UploadFailure {
  readonly name: string;
  readonly reason: string;
}

export interface UploadResult {
  readonly success: number;
  readonly failed: number;
  readonly okNames: readonly string[];
  readonly failures: readonly UploadFailure[];
}
