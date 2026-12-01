package com.shiguang.album.repository;

import com.shiguang.album.domain.Album;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface AlbumRepository {

    List<Album> findByOwner(long ownerId);

    List<Album> findPublic(Long categoryId);

    Optional<Album> findById(long id);

    long insert(long ownerId, String name, Long categoryId, int visibility, LocalDateTime now);

    void update(long id, String name, Long categoryId, int visibility, LocalDateTime now);

    void updateCover(long id, Long photoId, LocalDateTime now);

    void addPhotoCount(long id, int delta);

    void softDelete(long id, LocalDateTime now);

    void restore(long id, LocalDateTime now);

    void clearCategoryOnDeleted(long categoryId);

    int countByCategory(long categoryId);

    /** 凭邀请码进来的相册：只列公开且正常的，转私密后自动消失。 */
    List<Album> findJoinedByUser(long userId);

    Optional<Album> findByInvite(String code);

    void setInvite(long id, String code, LocalDateTime now);

    void transferOwner(long id, long ownerId, String ownerName, LocalDateTime now);
}
