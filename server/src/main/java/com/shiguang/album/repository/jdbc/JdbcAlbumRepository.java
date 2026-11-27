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
                "SELECT * FROM t_album WHERE owner_id = ? AND status = 0 ORDER BY updated_at DESC",
                MAPPER, ownerId);
    }

    @Override
    public Optional<Album> findById(long id) {
        List<Album> list = jdbc.query("SELECT * FROM t_album WHERE id = ?", MAPPER, id);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public long insert(long ownerId, String name, Long categoryId, LocalDateTime now) {
        KeyHolder kh = Sql.holder();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO t_album (owner_id, name, category_id, photo_count, status, created_at, updated_at) "
                            + "VALUES (?,?,?,0,0,?,?)",
                    new String[]{"id"});
            ps.setLong(1, ownerId);
            ps.setString(2, name);
            ps.setObject(3, categoryId);
            ps.setTimestamp(4, Sql.ts(now));
            ps.setTimestamp(5, Sql.ts(now));
            return ps;
        }, kh);
        return Sql.key(kh);
    }

    @Override
    public void update(long id, String name, Long categoryId, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET name = ?, category_id = ?, updated_at = ? WHERE id = ?",
                name, categoryId, Sql.ts(now), id);
    }

    @Override
    public void updateCover(long id, Long photoId, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET cover_photo_id = ?, updated_at = ? WHERE id = ?",
                photoId, Sql.ts(now), id);
    }

    @Override
    public void addPhotoCount(long id, int delta) {
        jdbc.update("UPDATE t_album SET photo_count = photo_count + ? WHERE id = ?", delta, id);
    }

    @Override
    public void softDelete(long id, LocalDateTime now) {
        jdbc.update("UPDATE t_album SET status = 1, updated_at = ? WHERE id = ?", Sql.ts(now), id);
    }

    @Override
    public int countByCategory(long categoryId) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_album WHERE category_id = ? AND status = 0",
                Integer.class, categoryId);
        return n == null ? 0 : n;
    }
}
