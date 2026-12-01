package com.shiguang.album.repository.jdbc;

import com.shiguang.album.domain.Photo;
import com.shiguang.album.repository.PhotoRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class JdbcPhotoRepository implements PhotoRepository {

    private static final RowMapper<Photo> MAPPER = (rs, i) -> new Photo(
            rs.getLong("id"),
            rs.getLong("album_id"),
            rs.getLong("owner_id"),
            rs.getString("file_key"),
            rs.getString("thumb_key"),
            rs.getString("original_name"),
            rs.getLong("size_bytes"),
            rs.getObject("width", Integer.class),
            rs.getObject("height", Integer.class),
            Sql.time(rs, "shot_at"),
            rs.getInt("status"),
            Sql.time(rs, "deleted_at"),
            Sql.time(rs, "created_at"),
            rs.getObject("album_category_id", Long.class),
            rs.getInt("zone"),
            rs.getInt("review"));

    private final JdbcTemplate jdbc;

    public JdbcPhotoRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public long insert(Photo p) {
        KeyHolder kh = Sql.holder();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO t_photo (album_id, owner_id, file_key, thumb_key, original_name, size_bytes, "
                            + "width, height, shot_at, album_category_id, zone, review, status, created_at) "
                            + "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?)",
                    new String[]{"id"});
            ps.setLong(1, p.albumId());
            ps.setLong(2, p.ownerId());
            ps.setString(3, p.fileKey());
            ps.setString(4, p.thumbKey());
            ps.setString(5, p.originalName());
            ps.setLong(6, p.sizeBytes());
            ps.setObject(7, p.width());
            ps.setObject(8, p.height());
            ps.setTimestamp(9, Sql.ts(p.shotAt()));
            ps.setObject(10, p.albumCategoryId());
            ps.setInt(11, p.zone());
            ps.setInt(12, p.review());
            ps.setTimestamp(13, Sql.ts(p.createdAt()));
            return ps;
        }, kh);
        return Sql.key(kh);
    }

    @Override
    public Optional<Photo> findById(long id) {
        List<Photo> list = jdbc.query("SELECT * FROM t_photo WHERE id = ?", MAPPER, id);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public Optional<Photo> findByFileKey(String fileKey) {
        List<Photo> list = jdbc.query("SELECT * FROM t_photo WHERE file_key = ?", MAPPER, fileKey);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public Optional<Photo> findByThumbKey(String thumbKey) {
        List<Photo> list = jdbc.query("SELECT * FROM t_photo WHERE thumb_key = ? LIMIT 1", MAPPER, thumbKey);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public List<Photo> pageByAlbum(long albumId, int status, int offset, int limit) {
        return jdbc.query(
                "SELECT * FROM t_photo WHERE album_id = ? AND status = ? AND zone = 0 "
                        + "ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                MAPPER, albumId, status, limit, offset);
    }

    @Override
    public int countByAlbum(long albumId, int status) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_photo WHERE album_id = ? AND status = ? AND zone = 0",
                Integer.class, albumId, status);
        return n == null ? 0 : n;
    }

    @Override
    public List<Photo> pageRecycle(long ownerId, int offset, int limit) {
        return jdbc.query(
                "SELECT * FROM t_photo WHERE owner_id = ? AND status = 1 "
                        + "ORDER BY deleted_at DESC, id DESC LIMIT ? OFFSET ?",
                MAPPER, ownerId, limit, offset);
    }

    @Override
    public int countRecycle(long ownerId) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_photo WHERE owner_id = ? AND status = 1",
                Integer.class, ownerId);
        return n == null ? 0 : n;
    }

    @Override
    public void updateStatus(long id, int status, LocalDateTime deletedAt) {
        jdbc.update("UPDATE t_photo SET status = ?, deleted_at = ? WHERE id = ?",
                status, Sql.ts(deletedAt), id);
    }

    @Override
    public void softDeleteByAlbum(long albumId, LocalDateTime deletedAt) {
        jdbc.update("UPDATE t_photo SET status = 1, deleted_at = ? WHERE album_id = ? AND status = 0",
                Sql.ts(deletedAt), albumId);
    }

    @Override
    public List<Long> listIdsByAlbum(long albumId) {
        return jdbc.queryForList(
                "SELECT id FROM t_photo WHERE album_id = ? AND status = 0 AND zone = 0 ORDER BY created_at DESC, id DESC",
                Long.class, albumId);
    }

    @Override
    public List<Photo> findExpired(LocalDateTime before, int limit) {
        return jdbc.query(
                "SELECT * FROM t_photo WHERE status = 1 AND deleted_at <= ? ORDER BY deleted_at LIMIT ?",
                MAPPER, Sql.ts(before), limit);
    }

    @Override
    public void deleteById(long id) {
        jdbc.update("DELETE FROM t_photo WHERE id = ?", id);
    }

    @Override
    public int countPending(long albumId) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_photo WHERE album_id = ? AND status = 0 AND zone = 1 AND review = 1",
                Integer.class, albumId);
        return n == null ? 0 : n;
    }

    @Override
    public List<Photo> listMemberZone(long albumId) {
        return jdbc.query("SELECT * FROM t_photo WHERE album_id = ? AND status = 0 AND zone = 1 "
                + "ORDER BY created_at DESC, id DESC", MAPPER, albumId);
    }

    @Override
    public void approve(long id) {
        jdbc.update("UPDATE t_photo SET zone = 0, review = 0 WHERE id = ?", id);
    }

    @Override
    public void rename(long id, String name) {
        jdbc.update("UPDATE t_photo SET original_name = ? WHERE id = ?", name, id);
    }

    @Override
    public void moveToAlbum(long id, long albumId) {
        jdbc.update("UPDATE t_photo SET album_id = ?, album_category_id = NULL WHERE id = ?", albumId, id);
    }

    @Override
    public List<Photo> listRecycleAll(long ownerId) {
        return jdbc.query("SELECT * FROM t_photo WHERE owner_id = ? AND status = 1 ORDER BY deleted_at DESC, id DESC",
                MAPPER, ownerId);
    }

    @Override
    public long sumBytesByOwner(long ownerId) {
        Long n = jdbc.queryForObject(
                "SELECT COALESCE(SUM(size_bytes), 0) FROM t_photo WHERE owner_id = ? AND status = 0",
                Long.class, ownerId);
        return n == null ? 0 : n;
    }

    @Override
    public Optional<Photo> findFirstInAlbum(long albumId) {
        List<Photo> list = jdbc.query(
                "SELECT * FROM t_photo WHERE album_id = ? AND status = 0 AND zone = 0 ORDER BY created_at, id LIMIT 1",
                MAPPER, albumId);
        return Optional.ofNullable(Sql.one(list));
    }
}
