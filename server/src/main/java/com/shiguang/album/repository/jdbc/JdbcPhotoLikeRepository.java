package com.shiguang.album.repository.jdbc;

import com.shiguang.album.repository.PhotoLikeRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public class JdbcPhotoLikeRepository implements PhotoLikeRepository {

    private final JdbcTemplate jdbc;

    public JdbcPhotoLikeRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean exists(long photoId, long userId, String kind) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_photo_like WHERE photo_id = ? AND user_id = ? AND kind = ?",
                Integer.class, photoId, userId, kind);
        return n != null && n > 0;
    }

    @Override
    public void add(long photoId, long userId, String kind) {
        /* 重复点不该报错，唯一键兜住并发 */
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_photo_like WHERE photo_id = ? AND user_id = ? AND kind = ?",
                Integer.class, photoId, userId, kind);
        if (n != null && n > 0) {
            return;
        }
        try {
            jdbc.update("INSERT INTO t_photo_like (photo_id, user_id, kind, created_at) VALUES (?,?,?,?)",
                    photoId, userId, kind, LocalDateTime.now());
        } catch (DuplicateKeyException ignored) {
            /* 并发下另一个请求刚插进去，算成功 */
        }
    }

    @Override
    public void remove(long photoId, long userId, String kind) {
        jdbc.update("DELETE FROM t_photo_like WHERE photo_id = ? AND user_id = ? AND kind = ?",
                photoId, userId, kind);
    }

    @Override
    public int countByPhoto(long photoId, String kind) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_photo_like WHERE photo_id = ? AND kind = ?",
                Integer.class, photoId, kind);
        return n == null ? 0 : n;
    }

    @Override
    public int countByUser(long userId, String kind) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_photo_like WHERE user_id = ? AND kind = ?",
                Integer.class, userId, kind);
        return n == null ? 0 : n;
    }

    @Override
    public int countAll(String kind) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM t_photo_like WHERE kind = ?", Integer.class, kind);
        return n == null ? 0 : n;
    }

    @Override
    public void deleteByPhoto(long photoId) {
        jdbc.update("DELETE FROM t_photo_like WHERE photo_id = ?", photoId);
    }

    @Override
    public List<Long> photoIdsByUser(long userId, String kind) {
        return jdbc.queryForList(
                "SELECT photo_id FROM t_photo_like WHERE user_id = ? AND kind = ? ORDER BY id DESC",
                Long.class, userId, kind);
    }
}
