package com.shiguang.album.repository;

import com.shiguang.album.domain.Photo;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PhotoRepository {

    long insert(Photo photo);

    Optional<Photo> findById(long id);

    Optional<Photo> findByFileKey(String fileKey);

    Optional<Photo> findByThumbKey(String thumbKey);

    List<Photo> pageByAlbum(long albumId, int status, int offset, int limit);

    int countByAlbum(long albumId, int status);

    List<Photo> pageRecycle(long ownerId, int offset, int limit);

    int countRecycle(long ownerId);

    void updateStatus(long id, int status, LocalDateTime deletedAt);

    void softDeleteByAlbum(long albumId, LocalDateTime deletedAt);

    List<Long> listIdsByAlbum(long albumId);

    List<Photo> findExpired(LocalDateTime before, int limit);

    void deleteById(long id);

    Optional<Photo> findFirstInAlbum(long albumId);

    int countPending(long albumId);

    List<Photo> listMemberZone(long albumId);

    void approve(long id);

    void rename(long id, String name);

    void moveToAlbum(long id, long albumId);

    List<Photo> listRecycleAll(long ownerId);

    long sumBytesByOwner(long ownerId);
}
