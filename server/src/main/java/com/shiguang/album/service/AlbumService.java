package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Album;
import com.shiguang.album.domain.Category;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.CategoryRepository;
import com.shiguang.album.repository.PhotoRepository;
import com.shiguang.album.repository.UserRepository;
import com.shiguang.album.web.dto.AlbumView;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
public class AlbumService {

    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final AlbumRepository albums;
    private final PhotoRepository photos;
    private final CategoryRepository categories;
    private final UserRepository users;

    public AlbumService(AlbumRepository albums, PhotoRepository photos,
                        CategoryRepository categories, UserRepository users) {
        this.albums = albums;
        this.photos = photos;
        this.categories = categories;
        this.users = users;
    }

    public List<AlbumView> list(long uid) {
        return albums.findByOwner(uid).stream().map(a -> toView(a, uid)).toList();
    }

    public List<AlbumView> listPublic(long uid, Long categoryId) {
        return albums.findPublic(categoryId).stream().map(a -> toView(a, uid)).toList();
    }

    public AlbumView detail(long uid, long albumId) {
        return toView(requireReadable(uid, albumId), uid);
    }

    public Album requireReadable(long uid, long albumId) {
        Album album = albums.findById(albumId)
                .orElseThrow(() -> new BizException(404, "相册不存在"));
        if (album.status() != 0) {
            throw new BizException(404, "相册不存在");
        }
        if (album.ownerId() != uid && !album.isPublic()) {
            throw new BizException(403, "这本相册未公开");
        }
        return album;
    }

    public Album requireMine(long uid, long albumId) {
        Album album = albums.findById(albumId)
                .orElseThrow(() -> new BizException(404, "相册不存在"));
        if (album.status() != 0) {
            throw new BizException(404, "相册不存在");
        }
        if (album.ownerId() != uid) {
            throw new BizException(403, "这不是你的相册");
        }
        return album;
    }

    @Transactional
    public AlbumView create(long uid, String name, Long categoryId, Integer visibility) {
        String n = checkName(name);
        checkCategory(categoryId);
        int vis = checkVisibility(visibility, 0);
        long id = albums.insert(uid, n, categoryId, vis, LocalDateTime.now());
        return detail(uid, id);
    }

    @Transactional
    public AlbumView rename(long uid, long albumId, String name, Long categoryId, Integer visibility) {
        Album album = requireMine(uid, albumId);
        String n = checkName(name);
        checkCategory(categoryId);
        int vis = checkVisibility(visibility, album.visibility());
        albums.update(album.id(), n, categoryId, vis, LocalDateTime.now());
        return detail(uid, albumId);
    }

    @Transactional
    public void remove(long uid, long albumId) {
        Album album = requireMine(uid, albumId);
        LocalDateTime now = LocalDateTime.now();
        photos.softDeleteByAlbum(album.id(), now);
        albums.softDelete(album.id(), now);
    }

    @Transactional
    public void setCover(long uid, long albumId, long photoId) {
        requireMine(uid, albumId);
        Photo photo = photos.findById(photoId)
                .orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.albumId() != albumId) {
            throw new BizException("这张照片不在这本相册里");
        }
        if (photo.status() != 0) {
            throw new BizException("只有正常状态的照片能设为封面");
        }
        albums.updateCover(albumId, photoId, LocalDateTime.now());
    }

    @Transactional
    public void clearCover(long uid, long albumId) {
        requireMine(uid, albumId);
        albums.updateCover(albumId, null, LocalDateTime.now());
    }

    private AlbumView toView(Album a, long viewerUid) {
        String categoryName = a.categoryId() == null ? null
                : categories.findById(a.categoryId()).map(Category::name).orElse(null);
        String ownerNick = users.findById(a.ownerId()).map(User::nickname).orElse("已注销");

        Photo manualCover = null;
        if (a.coverPhotoId() != null) {
            manualCover = photos.findById(a.coverPhotoId())
                    .filter(p -> p.status() == 0 && p.albumId() == a.id())
                    .orElse(null);
        }
        Photo displayCover = manualCover != null
                ? manualCover
                : photos.findFirstInAlbum(a.id()).orElse(null);
        String coverUrl = displayCover == null ? null : fileUrl(
                displayCover.thumbKey() != null ? displayCover.thumbKey() : displayCover.fileKey());

        return new AlbumView(
                a.id(), a.name(), a.categoryId(), categoryName, a.photoCount(),
                a.visibility(), a.ownerId(), ownerNick, a.ownerId() == viewerUid,
                manualCover == null ? null : manualCover.id(), coverUrl,
                a.updatedAt() == null ? null : a.updatedAt().format(FMT));
    }

    private String fileUrl(String key) {
        return "/api/files/" + key;
    }

    private String checkName(String name) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty() || n.length() > 30) {
            throw new BizException("相册名写 1 到 30 个字");
        }
        return n;
    }

    private void checkCategory(Long categoryId) {
        if (categoryId != null && categories.findById(categoryId).isEmpty()) {
            throw new BizException("类别不存在");
        }
    }

    private int checkVisibility(Integer visibility, int fallback) {
        if (visibility == null) {
            return fallback;
        }
        if (visibility != 0 && visibility != 1) {
            throw new BizException("可见性只能是 0（仅自己可见）或 1（公开）");
        }
        return visibility;
    }
}
