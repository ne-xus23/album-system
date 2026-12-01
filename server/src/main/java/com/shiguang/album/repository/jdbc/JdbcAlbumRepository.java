package com.shiguang.album.repository.jdbc;

import com.shiguang.album.domain.Album;
import com.shiguang.album.repository.AlbumRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class JdbcAlbumRepository implements AlbumRepository {

    private static final RowMapper<Album> MAPPER = (rs, i) -> new Album(
            rs.getLong("id"),
            rs.getLong("owner_id"),
            rs.getString("name"),
            rs.getObject("category_id", Long.class),
            rs.getObject("cover_photo_id", Long.class),
            rs.getInt("photo_count"),
            rs.getInt("visibility"),
            rs.getString("invite_code"),
            rs.getInt("status"),
            Sql.time(rs, "created_at"),
            Sql.time(rs, "updated_at"));

    private final JdbcTemplate jdbc;

    public JdbcAlbumRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Album> findByOwner(long ownerId) {
        return jdbc.query(
                "SELECT * FROM t_album WHERE owner_id = ? AND status = 0 ORDER BY updated_at DESC, id DESC",
                MAPPER, ownerId);
    }

    @Override
    public List<Album> findPublic(Long categoryId) {
        if (categoryId == null) {
            return jdbc.query(
                    "SELECT a.* FROM t_album a JOIN t_user u ON u.id = a.owner_id "
                            + "WHERE a.visibility = 1 AND a.status = 0 AND u.status = 1 "
                            + "ORDER BY a.updated_at DESC, a.id DESC",
                    MAPPER);
        }
        return jdbc.query(
                "SELECT a.* FROM t_album a JOIN t_user u ON u.id = a.owner_id "
                        + "WHERE a.visibility = 1 AND a.status = 0 AND u.status = 1 AND a.category_id = ? "
                        + "ORDER BY a.updated_at DESC, a.id DESC",
                MAPPER, categoryId);
    }

    @Override
    public Optional<Album> findById(long id) {
        List<Album> list = jdbc.query("SELECT * FROM t_album WHERE id = ?", MAPPER, id);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public long insert(long ownerId, String name, Long categoryId, int visibility, LocalDateTime now) {
        KeyHolder kh = Sql.holder();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO t_album (owner_id, name, category_id, photo_count, visibility, status, created_at, updated_at) "
                            + "VALUES (?,?,?,0,?,0,?,?)",
                    new String[]{"id"});
            ps.setLong(1, ownerId);
            ps.setString(2, name);
            ps.setObject(3, categoryId);
            ps.setInt(4, visibility);
            ps.setTimestamp(5, Sql.ts(now));
            ps.setTimestamp(6, Sql.ts(now));
            return ps;
        }, kh);
        return Sql.key(kh);
    }

    @Override
    public void update(long id, String name, Long categoryId, int visibility, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET name = ?, category_id = ?, visibility = ?, updated_at = ? WHERE id = ?",
                name, categoryId, visibility, Sql.ts(now), id);
    }

    @Override
    public void updateCover(long id, Long photoId, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET cover_photo_id = ?, updated_at = ? WHERE id = ?",
                photoId, Sql.ts(now), id);
    }

    @Override
    public void addPhotoCount(long id, int delta) {
        jdbc.update("UPDATE t_album SET photo_count = photo_count + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                delta, id);
    }

    @Override
    public void softDelete(long id, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET status = 1, photo_count = 0, cover_photo_id = NULL, updated_at = ? WHERE id = ?",
                Sql.ts(now), id);
    }

    @Override
    public void restore(long id, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET status = 0, updated_at = ? WHERE id = ?", Sql.ts(now), id);
    }

    @Override
    public void clearCategoryOnDeleted(long categoryId) {
        jdbc.update("UPDATE t_album SET category_id = NULL WHERE category_id = ? AND status = 1", categoryId);
    }

    @Override
    public int countByCategory(long categoryId) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_album WHERE category_id = ? AND status = 0",
                Integer.class, categoryId);
        return n == null ? 0 : n;
    }

    @Override
    public List<Album> findJoinedByUser(long userId) {
        return jdbc.query(
                "SELECT a.* FROM t_album a JOIN t_album_member m ON m.album_id = a.id "
                        + "WHERE m.user_id = ? AND a.status = 0 AND a.visibility = 1 "
                        + "ORDER BY a.updated_at DESC, a.id DESC",
                MAPPER, userId);
    }

    @Override
    public Optional<Album> findByInvite(String code) {
        if (code == null || code.isBlank()) {
            return Optional.empty();
        }
        List<Album> list = jdbc.query("SELECT * FROM t_album WHERE invite_code = ?", MAPPER, code);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public void setInvite(long id, String code, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET invite_code = ?, updated_at = ? WHERE id = ?", code, Sql.ts(now), id);
    }

    @Override
    public void transferOwner(long id, long ownerId, String ownerName, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET owner_id = ?, updated_at = ? WHERE id = ?",
                ownerId, Sql.ts(now), id);
    }
}
