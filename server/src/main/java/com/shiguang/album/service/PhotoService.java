package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.domain.Album;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.CommentRepository;
import com.shiguang.album.repository.PhotoRepository;
import com.shiguang.album.repository.UserRepository;
import com.shiguang.album.storage.StoragePort;
import com.shiguang.album.storage.Thumbnailer;
import com.shiguang.album.web.dto.PhotoView;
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

    private final long maxBytes;
    private final Set<String> allowed;
    private final int thumbWidth;
    private final int recycleDays;

    public PhotoService(PhotoRepository photos, AlbumRepository albums, CommentRepository comments,
                        UserRepository users, StoragePort storage, TransactionTemplate tx,
                        @Value("${album.upload.max-bytes}") long maxBytes,
                        @Value("${album.upload.allowed}") String allowed,
                        @Value("${album.upload.thumb-width}") int thumbWidth,
                        @Value("${album.cleanup.days}") int recycleDays) {
        this.photos = photos;
        this.albums = albums;
        this.comments = comments;
        this.users = users;
        this.storage = storage;
        this.tx = tx;
        this.maxBytes = maxBytes;
        this.allowed = new HashSet<>(Arrays.asList(allowed.toLowerCase(Locale.ROOT).split(",")));
        this.thumbWidth = thumbWidth;
        this.recycleDays = recycleDays;
    }

    /**
     * 多文件上传：逐个校验，坏的那个记原因跳过，好的照常入库。
     * 单个文件的「写记录 + 相册计数」放在一个事务里，失败就把刚落的文件删掉。
     */
    public UploadResult upload(long uid, long albumId, MultipartFile[] files) {
        Album album = albums.findById(albumId).orElseThrow(() -> new BizException(404, "相册不存在"));
        if (album.status() != 0) {
            throw new BizException(404, "相册不存在");
        }
        if (album.ownerId() != uid) {
            throw new BizException(403, "这不是你的相册");
        }
        if (files == null || files.length == 0) {
            throw new BizException("没选文件");
        }

        List<String> okNames = new ArrayList<>();
        List<UploadResult.Fail> failures = new ArrayList<>();

        for (MultipartFile file : files) {
            String name = safeOriginalName(file.getOriginalFilename());
            try {
                saveOne(uid, albumId, file, name);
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
        return new UploadResult(okNames.size(), failures.size(), okNames, failures);
    }

    private void saveOne(long uid, long albumId, MultipartFile file, String originalName) throws IOException {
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
                        null, 0, null, LocalDateTime.now());
                photos.insert(p);
                albums.addPhotoCount(albumId, 1);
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
        boolean publicReadable = photo.status() == 0
                && album != null && album.status() == 0 && album.isPublic()
                && owner != null && owner.isEnabled();
        if (!publicReadable) {
            throw new BizException(404, "文件不存在");
        }
        return storage.get(key);
    }

    public PageResult<PhotoView> page(long uid, long albumId, int page, int size) {
        Album album = albums.findById(albumId).orElseThrow(() -> new BizException(404, "相册不存在"));
        if (album.status() != 0) {
            throw new BizException(404, "相册不存在");
        }
        if (album.ownerId() != uid && !album.isPublic()) {
            throw new BizException(403, "这本相册未公开");
        }
        int p = Math.max(1, page);
        int s = Math.min(Math.max(1, size), 60);
        List<Photo> list = photos.pageByAlbum(albumId, 0, (p - 1) * s, s);
        int total = photos.countByAlbum(albumId, 0);
        return PageResult.of(list.stream().map(x -> toView(uid, x, album, null, null, null, null)).toList(), total, p, s);
    }

    public PhotoView detail(long uid, long photoId) {
        Photo photo = photos.findById(photoId).orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.status() != 0) {
            throw new BizException(404, "照片不在正常状态，可能已经进了回收站");
        }
        Album album = albums.findById(photo.albumId()).orElse(null);
        if (album == null || album.status() != 0) {
            throw new BizException(404, "所属相册不存在");
        }
        if (album.ownerId() != uid && !album.isPublic()) {
            throw new BizException(403, "这张照片所在的相册未公开");
        }
        List<Long> ids = photos.listIdsByAlbum(album.id());
        int idx = ids.indexOf(photoId);
        Long prevId = idx > 0 ? ids.get(idx - 1) : null;
        Long nextId = (idx >= 0 && idx < ids.size() - 1) ? ids.get(idx + 1) : null;
        Integer albumIndex = idx >= 0 ? idx + 1 : null;
        return toView(uid, photo, album, prevId, nextId, albumIndex, ids.size());
    }

    @Transactional
    public void moveToRecycle(long uid, long photoId) {
        Photo photo = requireOwner(uid, photoId);
        if (photo.status() != 0) {
            throw new BizException("这张照片已经在回收站了");
        }
        photos.updateStatus(photoId, 1, LocalDateTime.now());
        albums.addPhotoCount(photo.albumId(), -1);

        albums.findById(photo.albumId()).ifPresent(a -> {
            if (a.coverPhotoId() != null && a.coverPhotoId() == photoId) {
                Long next = photos.findFirstInAlbum(a.id()).map(Photo::id).orElse(null);
                albums.updateCover(a.id(), next, LocalDateTime.now());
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
                prevId, nextId, albumIndex, albumTotal);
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
