package com.shiguang.album.repository.jdbc;

import com.shiguang.album.domain.Category;
import com.shiguang.album.repository.CategoryRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class JdbcCategoryRepository implements CategoryRepository {

    private static final RowMapper<Category> MAPPER = (rs, i) -> new Category(
            rs.getLong("id"),
            rs.getString("name"),
            rs.getInt("sort_no"),
            Sql.time(rs, "created_at"));

    private final JdbcTemplate jdbc;

    public JdbcCategoryRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Category> findAll() {
        return jdbc.query("SELECT * FROM t_category ORDER BY sort_no, id", MAPPER);
    }

    @Override
    public Optional<Category> findById(long id) {
        List<Category> list = jdbc.query("SELECT * FROM t_category WHERE id = ?", MAPPER, id);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public Optional<Category> findByName(String name) {
        List<Category> list = jdbc.query("SELECT * FROM t_category WHERE name = ?", MAPPER, name);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public long insert(String name, int sortNo) {
        KeyHolder kh = Sql.holder();
        LocalDateTime now = LocalDateTime.now();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO t_category (name, sort_no, created_at) VALUES (?,?,?)",
                    new String[]{"id"});
            ps.setString(1, name);
            ps.setInt(2, sortNo);
            ps.setTimestamp(3, Sql.ts(now));
            return ps;
        }, kh);
        return Sql.key(kh);
    }

    @Override
    public void rename(long id, String name, int sortNo) {
        jdbc.update("UPDATE t_category SET name = ?, sort_no = ? WHERE id = ?", name, sortNo, id);
    }

    @Override
    public void deleteById(long id) {
        jdbc.update("DELETE FROM t_category WHERE id = ?", id);
    }

    @Override
    public int countAlbums(long categoryId) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_album WHERE category_id = ? AND status = 0",
                Integer.class, categoryId);
        return n == null ? 0 : n;
    }

    @Override
    public int detachAlbums(long categoryId) {
        return jdbc.update(
                "UPDATE t_album SET category_id = NULL, updated_at = ? WHERE category_id = ?",
                Sql.ts(LocalDateTime.now()), categoryId);
    }

    @Override
    public int maxSortNo() {
        Integer n = jdbc.queryForObject("SELECT COALESCE(MAX(sort_no), 0) FROM t_category", Integer.class);
        return n == null ? 0 : n;
    }
}
