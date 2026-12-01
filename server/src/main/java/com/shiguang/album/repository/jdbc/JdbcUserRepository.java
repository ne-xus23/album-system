package com.shiguang.album.repository.jdbc;

import com.shiguang.album.domain.User;
import com.shiguang.album.repository.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class JdbcUserRepository implements UserRepository {

    private static final RowMapper<User> MAPPER = (rs, i) -> new User(
            rs.getLong("id"),
            rs.getString("email"),
            rs.getString("nickname"),
            rs.getString("pwd_hash"),
            rs.getString("avatar_key"),
            rs.getInt("role"),
            rs.getInt("status"),
            Sql.time(rs, "created_at"));

    private final JdbcTemplate jdbc;

    public JdbcUserRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<User> findByEmail(String email) {
        List<User> list = jdbc.query("SELECT * FROM t_user WHERE email = ?", MAPPER, email);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public Optional<User> findById(long id) {
        List<User> list = jdbc.query("SELECT * FROM t_user WHERE id = ?", MAPPER, id);
        return Optional.ofNullable(Sql.one(list));
    }

    @Override
    public long insert(String email, String nickname, String pwdHash, int role) {
        KeyHolder kh = Sql.holder();
        LocalDateTime now = LocalDateTime.now();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO t_user (email, nickname, pwd_hash, role, status, created_at) VALUES (?,?,?,?,1,?)",
                    new String[]{"id"});
            ps.setString(1, email);
            ps.setString(2, nickname);
            ps.setString(3, pwdHash);
            ps.setInt(4, role);
            ps.setTimestamp(5, Sql.ts(now));
            return ps;
        }, kh);
        return Sql.key(kh);
    }

    @Override
    public void updateProfile(long id, String nickname, String avatarKey) {
        jdbc.update("UPDATE t_user SET nickname = ?, avatar_key = ? WHERE id = ?", nickname, avatarKey, id);
    }

    @Override
    public void updatePassword(long id, String pwdHash) {
        jdbc.update("UPDATE t_user SET pwd_hash = ? WHERE id = ?", pwdHash, id);
    }

    @Override
    public void updateStatus(long id, int status) {
        jdbc.update("UPDATE t_user SET status = ? WHERE id = ?", status, id);
    }

    @Override
    public void updateRole(long id, int role) {
        jdbc.update("UPDATE t_user SET role = ? WHERE id = ?", role, id);
    }

    @Override
    public List<User> search(String keyword, int offset, int limit) {
        String like = escapeLike(keyword);
        return jdbc.query(
                "SELECT * FROM t_user WHERE email LIKE ? ESCAPE '\\' OR nickname LIKE ? ESCAPE '\\' "
                        + "ORDER BY id DESC LIMIT ? OFFSET ?",
                MAPPER, like, like, limit, offset);
    }

    @Override
    public int countSearch(String keyword) {
        String like = escapeLike(keyword);
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_user WHERE email LIKE ? ESCAPE '\\' OR nickname LIKE ? ESCAPE '\\'",
                Integer.class, like, like);
        return n == null ? 0 : n;
    }

    private String escapeLike(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return "%";
        }
        String escaped = keyword.trim()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return "%" + escaped + "%";
    }
}
