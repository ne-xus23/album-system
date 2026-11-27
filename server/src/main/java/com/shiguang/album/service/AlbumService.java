package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.Album;
import com.shiguang.album.domain.Category;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.CategoryRepository;
import com.shiguang.album.repository.PhotoRepository;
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

    public AlbumService(AlbumRepository albums, PhotoRepository photos, CategoryRepository categories) {
        this.albums = albums;
        this.photos = photos;
        this.categories = categories;
    }

    public List<AlbumView> list(long uid) {
        return albums.findByOwner(uid).stream().map(this::toView).toList();
    }

    public AlbumView detail(long uid, long albumId) {
        return toView(requireMine(uid, albumId));
    }

    public Album requireMine(long uid, long albumId) {
        Album album = albums.findById(albumId)
                .orElseThrow(() -> new BizException(404, "相册不存在"));
        if (album.ownerId() != uid || album.status() != 0) {
            throw new BizException(403, "这不是你的相册");
        }
        return album;
    }

    @Transactional
    public AlbumView create(long uid, String name, Long categoryId) {
        String n = checkName(name);
        checkCategory(categoryId);
        long id = albums.insert(uid, n, categoryId, LocalDateTime.now());
        return detail(uid, id);
    }

    @Transactional
    public AlbumView rename(long uid, long albumId, String name, Long categoryId) {
        Album album = requireMine(uid, albumId);
        String n = checkName(name);
        checkCategory(categoryId);
        albums.update(album.id(), n, categoryId, LocalDateTime.now());
        return detail(uid, albumId);
    }

    @Transactional
    public void remove(long uid, long albumId) {
        Album album = requireMine(uid, albumId);
        albums.softDelete(album.id(), LocalDateTime.now());
    }

    @Transactional
    public void setCover(long uid, long albumId, long photoId) {
        requireMine(uid, albumId);
        Photo photo = photos.findById(photoId)
                .orElseThrow(() -> new BizException(404, "照片不存在"));
        if (photo.albumId() != albumId) {
            throw new BizException("这张照片不在这本相册里");
        }
        albums.updateCover(albumId, photoId, LocalDateTime.now());
    }

    private AlbumView toView(Album a) {
        String categoryName = a.categoryId() == null ? null
                : categories.findById(a.categoryId()).map(Category::name).orElse(null);

        Photo cover = null;
        if (a.coverPhotoId() != null) {
            cover = photos.findById(a.coverPhotoId()).orElse(null);
        }
        if (cover == null) {
            cover = photos.findFirstInAlbum(a.id()).orElse(null);
        }
        String coverUrl = cover == null ? null : fileUrl(
                cover.thumbKey() != null ? cover.thumbKey() : cover.fileKey());

        return new AlbumView(
                a.id(), a.name(), a.categoryId(), categoryName, a.photoCount(),
                cover == null ? null : cover.id(), coverUrl,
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
}
