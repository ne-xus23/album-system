package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.domain.Album;
import com.shiguang.album.domain.AlbumCategory;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.web.dto.AlbumPhotosView;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.CommentRepository;
import com.shiguang.album.repository.PhotoLikeRepository;
import com.shiguang.album.repository.PhotoRepository;
import com.shiguang.album.repository.UserRepository;
import com.shiguang.album.repository.jdbc.AlbumShareRepository;
import com.shiguang.album.storage.StoragePort;
import com.shiguang.album.storage.Thumbnailer;
import com.shiguang.album.web.dto.PhotoView;
import com.shiguang.album.web.dto.StorageView;
import com.shiguang.album.web.dto.UploadResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class PhotoService {

    private static final Logger log = LoggerFactory.getLogger(PhotoService.class);
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final PhotoRepository photos;
    private final AlbumRepository albums;
    private final CommentRepository comments;
    private final UserRepository users;
    private final StoragePort storage;
    private final TransactionTemplate tx;
    private final AlbumAccessService access;
    private final AlbumShareRepository share;
    private final PhotoLikeRepository likes;

    private final long maxBytes;
    private final Set<String> allowed;
    private final int thumbWidth;
    private final int recycleDays;
    private final long quotaBytes;

    public PhotoService(PhotoRepository photos, AlbumRepository albums, CommentRepository comments,
                        UserRepository users, StoragePort storage, TransactionTemplate tx,
                        AlbumAccessService access, AlbumShareRepository share, PhotoLikeRepository likes,
                        @Value("${album.upload.max-bytes}") long maxBytes,
                        @Value("${album.upload.allowed}") String allowed,
                        @Value("${album.upload.thumb-width}") int thumbWidth,
                        @Value("${album.cleanup.days}") int recycleDays,
                        @Value("${album.storage.quota-bytes:1073741824}") long quotaBytes) {
        this.photos = photos;
        this.albums = albums;
        this.comments = comments;
        this.users = users;
        this.storage = storage;
        this.tx = tx;
        this.access = access;
        this.share = share;
        this.likes = likes;
        this.maxBytes = maxBytes;
        this.allowed = new HashSet<>(Arrays.asList(allowed.toLowerCase(Locale.ROOT).split(",")));
        this.thumbWidth = thumbWidth;
        this.recycleDays = recycleDays;
        this.quotaBytes = quotaBytes;
    }

    /** 上传时带的相册内类别：空表示不归类，给了就必须是这本相册自己的类别。 */
    private Long parseCategory(String raw, long albumId) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        long id;
        try {
            id = Long.parseLong(raw.trim());
        } catch (NumberFormatException e) {
            throw new BizException(400, "类别参数不对");
        }
        return share.findCategory(id)
                .filter(c -> c.albumId() == albumId)
                .map(AlbumCategory::id)
                .orElseThrow(() -> new BizException(404, "这本相册里没有这个类别"));
    }

    /**
     * 多文件上传：逐个校验，坏的那个记原因跳过，好的照常入库。
     * 单个文件的「写记录 + 相册计数」放在一个事务里，失败就把刚落的文件删掉。
     */
    public UploadResult upload(long uid, long albumId, MultipartFile[] files, String categoryParam) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        Album album = ac.album();
        boolean mainZone = ac.can().uploadMain();
        if (!mainZone && !ac.can().uploadMember()) {
            throw new BizException(403, "访客只能看，不能上传");
        }
        Long albumCategoryId = parseCategory(categoryParam, albumId);
        /* 一作和管理员传的进主区；成员传的进成员区等审核 */
        int zone = mainZone ? 0 : 1;
        int review = mainZone ? 0 : 1;
        if (files == null || files.length == 0) {
            throw new BizException("没选文件");
        }

        List<String> okNames = new ArrayList<>();
        List<UploadResult.Fail> failures = new ArrayList<>();

        for (MultipartFile file : files) {
            String name = safeOriginalName(file.getOriginalFilename());
            try {
                saveOne(uid, albumId, file, name, albumCategoryId, zone, review);
                okNames.add(name);
            } catch (BizException e) {
                failures.add(new UploadResult.Fail(name, e.getMessage()));
            } catch (Exception e) {
                log.warn("上传失败 {}", name, e);
                failures.add(new UploadResult.Fail(name, "处理失败，换一张试试"));
            }
        }

        if (okNames.isEmpty() && !failures.isEmpty()) {
            throw new BizException(failures.get(0).reason());
        }
        return new UploadResult(okNames.size(), failures.size(), okNames, failures, zone, review);
    }

    private void saveOne(long uid, long albumId, MultipartFile file, String originalName,
                         Long albumCategoryId, int zone, int review) throws IOException {
        if (file.isEmpty()) {
            throw new BizException("空文件");
        }
        if (file.getSize() > maxBytes) {
            throw new BizException("超过 " + (maxBytes / 1024 / 1024) + " MB");
        }
        String ext = extOf(file.getOriginalFilename());
        if (!allowed.contains(ext)) {
            throw new BizException("只收 " + String.join("、", allowed));
        }

        byte[] data = file.getBytes();
        Thumbnailer.Meta meta;
        try {
            meta = Thumbnailer.read(data, thumbWidth);
        } catch (IOException e) {
            throw new BizException("不是有效的图片文件");
        }

        String fileKey = keyOf(ext);
        String thumbKey = keyOf("jpg");
        storage.put(fileKey, data, file.getContentType());
        storage.put(thumbKey, meta.thumb(), "image/jpeg");

        try {
            tx.executeWithoutResult(status -> {
                Photo p = new Photo(null, albumId, uid, fileKey, thumbKey,
                        originalName, data.length, meta.width(), meta.height(),
                        null, 0, null, LocalDateTime.now(), albumCategoryId, zone, review);
                photos.insert(p);
                if (zone == 0) {
                    albums.addPhotoCount(albumId, 1);
                }
            });
        } catch (RuntimeException e) {
            storage.delete(fileKey);
            storage.delete(thumbKey);
            throw e;
        }
    }

    /** 校验文件访问权限并返回字节流：非本人无权读取私密/回收站/已停用用户的照片，统一返回 404 防探测。 */
    public byte[] readFile(long uid, String key) {
        if (key == null || key.isBlank()
                || key.contains("..") || key.contains("\\") || key.startsWith("/") || key.indexOf('\0') >= 0) {
            throw new BizException(404, "文件不存在");
        }
        Photo photo = photos.findByFileKey(key)
                .or(() -> photos.findByThumbKey(key))
                .orElseThrow(() -> new BizException(404, "文件不存在"));
        if (photo.ownerId() != null && photo.ownerId() == uid) {
            return storage.get(key);
        }
        Album album = albums.findById(photo.albumId()).orElse(null);
        User owner = users.findById(photo.ownerId()).orElse(null);
        boolean readable = false;
        if (photo.status() == 0 && album != null && album.status() == 0
                && owner != null && owner.isEnabled()) {
            String role = access.roleOf(album, uid);
            readable = access.perms(role, album).view();
        }
        if (!readable) {
            throw new BizException(404, "文件不存在");
        }
        return storage.get(key);
    }

    /**
     * 相册照片：主区分页 + 成员区一次给全。
     * catFilter 传 "" 或不传表示全部，"none" 表示未归类，其余按相册内类别 id 过滤。
     */
    public AlbumPhotosView page(long uid, long albumId, int page, int size, String catFilter) {
        AlbumAccessService.Access ac = access.requireView(uid, albumId);
        Album album = ac.album();
        int p = Math.max(1, page);
        int s = Math.min(Math.max(1, size), 60);

        boolean all = catFilter == null || catFilter.isBlank();
        boolean unset = !all && "none".equals(catFilter);
        Long catId = null;
        if (!all && !unset) {
            try {
                catId = Long.parseLong(catFilter.trim());
            } catch (NumberFormatException e) {
                throw new BizException(400, "类别参数不对");
            }
        }

        List<Photo> list = photos.pageByAlbum(albumId, 0, (p - 1) * s, s);
        /* 相册内类别筛选：翻页前先在内存里过一遍（一本相册的照片量不大） */
        if (!all) {
            final boolean wantUnset = unset;
            final Long wantId = catId;
            list = list.stream()
                    .filter(x -> wantUnset ? x.albumCategoryId() == null
                            : (x.albumCategoryId() != null && x.albumCategoryId().equals(wantId)))
                    .toList();
        }
        int total = photos.countByAlbum(albumId, 0);
        List<Photo> memberZone = photos.listMemberZone(albumId);
        if (!all) {
            final boolean wantUnset = unset;
            final Long wantId = catId;
            memberZone = memberZone.stream()
                    .filter(x -> wantUnset ? x.albumCategoryId() == null
                            : (x.albumCategoryId() != null && x.albumCategoryId().equals(wantId)))
                    .toList();
        }
        return new AlbumPhotosView(
                list.stream().map(x -> toView(uid, x, album, null, null, null, null)).toList(),
                total, p, s,
                memberZone.stream().map(x -> toView(uid, x, album, null, null, null, null)).toList(),
                (int) memberZone.stream().filter(x -> x.review() == 1).count(),
                ac.role(), ac.can());
    }

    public PhotoView detail(long uid, long photoId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException(404, "照片不在正常状态，可能已经进了回收站");
        }
        AlbumAccessService.Access ac = access.requireView(uid, photo.albumId());
        Album album = ac.album();
        List<Long> ids = photos.listIdsByAlbum(album.id());
        int idx = ids.indexOf(photoId);
        Long prevId = idx > 0 ? ids.get(idx - 1) : null;
        Long nextId = (idx >= 0 && idx < ids.size() - 1) ? ids.get(idx + 1) : null;
        Integer albumIndex = idx >= 0 ? idx + 1 : null;
        return toView(uid, photo, album, prevId, nextId, albumIndex, ids.size());
    }

    @Transactional
    public void moveToRecycle(long uid, long photoId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException("这张照片已经在回收站了");
        }
        AlbumAccessService.Access ac = access.requireView(uid, photo.albumId());

        /* 成员区：直接真删、不进回收站；成员只能删自己传的 */
        if (photo.inMemberZone()) {
            boolean own = photo.ownerId() != null && photo.ownerId() == uid;
            if (!ac.can().deleteMain() && !(own && ac.can().deleteOwnMemberPhoto())) {
                throw new BizException(403, "成员区的照片只能删自己传的");
            }
            deleteForever(photo);
            return;
        }

        if (!ac.can().deleteMain()) {
            throw new BizException(403, "成员不能删相册里的照片，只能删自己传在成员区的");
        }
        photos.updateStatus(photoId, 1, LocalDateTime.now());
        albums.addPhotoCount(photo.albumId(), -1);

        albums.findById(photo.albumId()).ifPresent(a -> {
            if (a.coverPhotoId() != null && a.coverPhotoId() == photoId) {
                albums.updateCover(a.id(), null, LocalDateTime.now());
            }
        });
    }

    /** 审核通过：从成员区挪进相册主区，类别不变。 */
    @Transactional
    public void approve(long uid, long photoId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        AlbumAccessService.Access ac = access.requireView(uid, photo.albumId());
        if (!ac.can().review()) {
            throw new BizException(403, "只有一作和管理员能审核");
        }
        if (!photo.inMemberZone()) {
            throw new BizException(400, "这张照片不在成员区");
        }
        photos.approve(photoId);
        albums.addPhotoCount(photo.albumId(), 1);
        albums.findById(photo.albumId()).ifPresent(a -> {
            if (a.coverPhotoId() == null) {
                albums.updateCover(a.id(), photoId, LocalDateTime.now());
            }
        });
    }

    @Transactional
    public void restore(long uid, long photoId) {
        Photo photo = requireOwner(uid, photoId);
        if (photo.status() != 1) {
            throw new BizException("这张照片不在回收站");
        }
        albums.findById(photo.albumId()).ifPresent(a -> {
            if (a.status() == 1) {
                albums.restore(a.id(), LocalDateTime.now());
            }
        });
        photos.updateStatus(photoId, 0, null);
        albums.addPhotoCount(photo.albumId(), 1);
    }

    @Transactional
    public void purge(long uid, long photoId) {
        Photo photo = requireOwner(uid, photoId);
        if (photo.status() != 1) {
            throw new BizException("只有回收站里的照片能彻底删");
        }
        deleteForever(photo);
    }

    public PageResult<PhotoView> recyclePage(long uid, int page, int size) {
        int p = Math.max(1, page);
        int s = Math.min(Math.max(1, size), 60);
        List<Photo> list = photos.pageRecycle(uid, (p - 1) * s, s);
        int total = photos.countRecycle(uid);
        // 回收站里的照片，原相册可能还在，也可能已经被删了；能查到的就把名字带上
        Map<Long, Album> byId = new HashMap<>();
        for (Photo x : list) {
            byId.computeIfAbsent(x.albumId(), id -> albums.findById(id).orElse(null));
        }
        return PageResult.of(
                list.stream().map(x -> toView(uid, x, byId.get(x.albumId()), null, null, null, null)).toList(), total, p, s);
    }

    /** 每天凌晨扫一遍：回收站里超过保留期的，真删。 */
    @Scheduled(cron = "${album.cleanup.cron}")
    public void cleanupExpired() {
        LocalDateTime before = LocalDateTime.now().minusDays(recycleDays);
        List<Photo> expired = photos.findExpired(before, 200);
        if (expired.isEmpty()) {
            return;
        }
        int cleaned = 0;
        for (Photo p : expired) {
            try {
                tx.executeWithoutResult(status -> deleteForever(p));
                cleaned++;
            } catch (Exception e) {
                log.warn("清理照片 {} 失败", p.id(), e);
            }
        }
        log.info("到期清理 {}/{} 张", cleaned, expired.size());
    }

    private void deleteForever(Photo photo) {
        comments.deleteByPhoto(photo.id());
        likes.deleteByPhoto(photo.id());
        photos.deleteById(photo.id());
        Runnable deleteFiles = () -> {
            storage.delete(photo.fileKey());
            if (photo.thumbKey() != null) {
                storage.delete(photo.thumbKey());
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    deleteFiles.run();
                }
            });
        } else {
            deleteFiles.run();
        }
    }

    private String safeOriginalName(String raw) {
        if (raw == null || raw.isBlank()) {
            return "未命名";
        }
        String normalized = raw.replace('\\', '/');
        int slash = normalized.lastIndexOf('/');
        String name = (slash >= 0 ? normalized.substring(slash + 1) : normalized).trim();
        if (name.isEmpty()) {
            return "未命名";
        }
        if (name.length() <= 200) {
            return name;
        }
        int dot = name.lastIndexOf('.');
        if (dot > 0 && name.length() - dot <= 16) {
            String ext = name.substring(dot);
            return name.substring(0, 200 - ext.length()) + ext;
        }
        return name.substring(0, 200);
    }

    private Photo requireOwner(long uid, long photoId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.ownerId() != uid) {
            throw new BizException(403, "这张照片不是你的");
        }
        return photo;
    }

    /** 改名：上传者本人、或者这本相册的一作/管理员。 */
    @Transactional
    public void rename(long uid, long photoId, String rawName) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException(400, "回收站里的照片先恢复再改名");
        }
        AlbumAccessService.Access ac = access.requireView(uid, photo.albumId());
        boolean mine = photo.ownerId() != null && photo.ownerId() == uid;
        if (!mine && !ac.can().editAlbum()) {
            throw new BizException(403, "只能给自己的照片改名");
        }
        String name = rawName == null ? "" : rawName.trim();
        if (name.isEmpty()) {
            throw new BizException(400, "名字不能空着");
        }
        if (name.length() > 60) {
            throw new BizException(400, "名字最多 60 个字");
        }
        photos.rename(photoId, name);
    }

    /** 移动到自己的另一本相册：相册内类别跨相册没有意义，一起清掉。 */
    @Transactional
    public void moveToAlbum(long uid, long photoId, long targetAlbumId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException(400, "回收站里的照片先恢复再移动");
        }
        if (photo.inMemberZone()) {
            throw new BizException(400, "成员区的照片要先审核进相册才能移动");
        }
        AlbumAccessService.Access ac = access.requireView(uid, photo.albumId());
        if (!ac.can().editAlbum()) {
            throw new BizException(403, "只有一作和管理员能移动照片");
        }
        if (targetAlbumId == photo.albumId()) {
            return;
        }
        Album target = albums.findById(targetAlbumId)
                .filter(a -> a.status() == 0)
                .orElseThrow(() -> new BizException(404, "目标相册不存在"));
        if (target.ownerId() != uid) {
            throw new BizException(403, "只能挪到自己的相册里");
        }

        long fromId = photo.albumId();
        photos.moveToAlbum(photoId, targetAlbumId);
        albums.addPhotoCount(fromId, -1);
        albums.addPhotoCount(targetAlbumId, 1);

        /* 封面跟着走：原相册封面被挪走了就换一张，目标相册没封面就用这张 */
        albums.findById(fromId).ifPresent(a -> {
            if (a.coverPhotoId() != null && a.coverPhotoId() == photoId) {
                Long next = photos.findFirstInAlbum(fromId).map(Photo::id).orElse(null);
                albums.updateCover(fromId, next, LocalDateTime.now());
            }
        });
        albums.findById(targetAlbumId).ifPresent(a -> {
            if (a.coverPhotoId() == null) {
                albums.updateCover(targetAlbumId, photoId, LocalDateTime.now());
            }
        });
    }

    /** 回收站「全部恢复」：把这名用户回收站里的照片一次性还原。 */
    @Transactional
    public int restoreAll(long uid) {
        List<Photo> list = photos.listRecycleAll(uid);
        int n = 0;
        for (Photo p : list) {
            albums.findById(p.albumId()).ifPresent(a -> {
                if (a.status() == 1) {
                    albums.restore(a.id(), LocalDateTime.now());
                }
            });
            photos.updateStatus(p.id(), 0, null);
            albums.addPhotoCount(p.albumId(), 1);
            n++;
        }
        return n;
    }

    /** 回收站「清空」：一条条真删，文件跟着走。 */
    @Transactional
    public int purgeAll(long uid) {
        List<Photo> list = photos.listRecycleAll(uid);
        for (Photo p : list) {
            deleteForever(p);
        }
        return list.size();
    }

    /** 点赞 / 收藏：点一下切换，返回切换后的状态和总数。 */
    @Transactional
    public Map<String, Object> toggleLike(long uid, long photoId, String kind) {
        if (!"like".equals(kind) && !"fav".equals(kind)) {
            throw new BizException(400, "只支持 like 或 fav");
        }
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException(404, "照片不在正常状态");
        }
        access.requireView(uid, photo.albumId());
        boolean on = likes.exists(photoId, uid, kind);
        if (on) {
            likes.remove(photoId, uid, kind);
        } else {
            likes.add(photoId, uid, kind);
        }
        return Map.of("on", !on, "count", likes.countByPhoto(photoId, kind));
    }

    /** 点赞 / 收藏的当前状态，照片页一进来就取一次。 */
    public Map<String, Object> likeState(long uid, long photoId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException(404, "照片不在正常状态");
        }
        access.requireView(uid, photo.albumId());
        return Map.of(
                "likeCount", likes.countByPhoto(photoId, "like"),
                "favCount", likes.countByPhoto(photoId, "fav"),
                "liked", likes.exists(photoId, uid, "like"),
                "faved", likes.exists(photoId, uid, "fav"));
    }

    /** 我收藏的照片：相册没权限或照片已删的跳过，不让收藏夹成为越权入口。 */
    public List<PhotoView> favorites(long uid) {
        List<PhotoView> out = new ArrayList<>();
        for (Long id : likes.photoIdsByUser(uid, "fav")) {
            Photo p = photos.findById(id).orElse(null);
            if (p == null || p.status() != 0) {
                continue;
            }
            Album a = albums.findById(p.albumId()).filter(x -> x.status() == 0).orElse(null);
            if (a == null) {
                continue;
            }
            try {
                access.requireView(uid, a.id());
                out.add(toView(uid, p, a, null, null, null, null));
            } catch (BizException ignored) {
                /* 已经没权限看这本相册了，收藏夹里也不该出现 */
            }
        }
        return out;
    }

    /** 个人空间用量。 */
    public StorageView storage(long uid) {
        long used = photos.sumBytesByOwner(uid);
        List<Album> mine = albums.findByOwner(uid);
        long photoCount = mine.stream().mapToLong(a -> a.photoCount()).sum();
        return new StorageView(used, quotaBytes, photoCount, mine.size(),
                likes.countByUser(uid, "like"), likes.countByUser(uid, "fav"));
    }

    private PhotoView toView(long uid, Photo p, Album album,
                             Long prevId, Long nextId, Integer albumIndex, Integer albumTotal) {
        String ownerNick = users.findById(p.ownerId()).map(User::nickname).orElse("已注销");
        String albumName = album == null ? null : album.name();
        return new PhotoView(
                p.id(), p.albumId(), albumName,
                "/api/files/" + p.fileKey(),
                p.thumbKey() == null ? null : "/api/files/" + p.thumbKey(),
                p.originalName(), p.sizeBytes(), p.width(), p.height(),
                p.shotAt() == null ? null : p.shotAt().format(FMT),
                p.createdAt() == null ? null : p.createdAt().format(FMT),
                p.deletedAt() == null ? null : p.deletedAt().format(FMT),
                ownerNick, p.ownerId() == uid, p.status(),
                comments.countByPhoto(p.id()),
                prevId, nextId, albumIndex, albumTotal,
                p.albumCategoryId(), p.zone(), p.review(), ownerNick,
                likes.countByPhoto(p.id(), "like"), likes.countByPhoto(p.id(), "fav"),
                likes.exists(p.id(), uid, "like"), likes.exists(p.id(), uid, "fav"));
    }

    private String extOf(String name) {
        if (name == null || !name.contains(".")) {
            throw new BizException("文件没有扩展名");
        }
        return name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    }

    private String keyOf(String ext) {
        LocalDate d = LocalDate.now();
        return "%d/%02d/%s.%s".formatted(d.getYear(), d.getMonthValue(),
                UUID.randomUUID().toString().replace("-", ""), ext);
    }
}
