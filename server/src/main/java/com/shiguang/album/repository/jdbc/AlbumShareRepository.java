package com.shiguang.album.repository.jdbc;

import com.shiguang.album.domain.AlbumCategory;
import com.shiguang.album.domain.AlbumMember;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * 相册成员与相册内类别。
 * 一作不在这张表里（就是 t_album.owner_id），这里只存管理员 / 成员 / 访客。
 */
@Repository
public class AlbumShareRepository {

    private static final RowMapper<AlbumMember> MEMBER = (rs, i) -> new AlbumMember(
            rs.getLong("id"),
            rs.getLong("album_id"),
            rs.getLong("user_id"),
            rs.getString("nickname"),
            rs.getInt("role"),
            Sql.time(rs, "created_at"));

    private static final RowMapper<AlbumCategory> CATEGORY = (rs, i) -> new AlbumCategory(
            rs.getLong("id"),
            rs.getLong("album_id"),
            rs.getString("name"),
            rs.getInt("sort_no"),
            Sql.time(rs, "created_at"));

    private final JdbcTemplate jdbc;

    public AlbumShareRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /* ---------------- 成员 ---------------- */

    public Optional<AlbumMember> findMember(long albumId, long userId) {
        List<AlbumMember> list = jdbc.query(
                "SELECT * FROM t_album_member WHERE album_id = ? AND user_id = ?", MEMBER, albumId, userId);
        return Optional.ofNullable(Sql.one(list));
    }

    public List<AlbumMember> listMembers(long albumId) {
        return jdbc.query("SELECT * FROM t_album_member WHERE album_id = ? ORDER BY created_at, id",
                MEMBER, albumId);
    }

    public int countMembers(long albumId) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM t_album_member WHERE album_id = ?",
                Integer.class, albumId);
        return n == null ? 0 : n;
    }

    public long addMember(long albumId, long userId, String nickname, int role, LocalDateTime now) {
        KeyHolder kh = Sql.holder();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO t_album_member (album_id, user_id, nickname, role, created_at) VALUES (?,?,?,?,?)",
                    new String[]{"id"});
            ps.setLong(1, albumId);
            ps.setLong(2, userId);
            ps.setString(3, nickname);
            ps.setInt(4, role);
            ps.setTimestamp(5, Sql.ts(now));
            return ps;
        }, kh);
        return Sql.key(kh);
    }

    public void updateRole(long id, int role) {
        jdbc.update("UPDATE t_album_member SET role = ? WHERE id = ?", role, id);
    }

    public void removeMember(long id) {
        jdbc.update("DELETE FROM t_album_member WHERE id = ?", id);
    }

    public void removeMemberByUser(long albumId, long userId) {
        jdbc.update("DELETE FROM t_album_member WHERE album_id = ? AND user_id = ?", albumId, userId);
    }

    /* ---------------- 相册内类别 ---------------- */

    public List<AlbumCategory> listCategories(long albumId) {
        return jdbc.query("SELECT * FROM t_album_category WHERE album_id = ? ORDER BY sort_no, id",
                CATEGORY, albumId);
    }

    public Optional<AlbumCategory> findCategory(long id) {
        List<AlbumCategory> list = jdbc.query("SELECT * FROM t_album_category WHERE id = ?", CATEGORY, id);
        return Optional.ofNullable(Sql.one(list));
    }

    public long addCategory(long albumId, String name, int sortNo, LocalDateTime now) {
        KeyHolder kh = Sql.holder();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO t_album_category (album_id, name, sort_no, created_at) VALUES (?,?,?,?)",
                    new String[]{"id"});
            ps.setLong(1, albumId);
            ps.setString(2, name);
            ps.setInt(3, sortNo);
            ps.setTimestamp(4, Sql.ts(now));
            return ps;
        }, kh);
        return Sql.key(kh);
    }

    public void renameCategory(long id, String name, int sortNo) {
        jdbc.update("UPDATE t_album_category SET name = ?, sort_no = ? WHERE id = ?", name, sortNo, id);
    }

    public void deleteCategory(long id) {
        jdbc.update("DELETE FROM t_album_category WHERE id = ?", id);
    }

    public int maxSort(long albumId) {
        Integer n = jdbc.queryForObject(
                "SELECT COALESCE(MAX(sort_no), 0) FROM t_album_category WHERE album_id = ?",
                Integer.class, albumId);
        return n == null ? 0 : n;
    }

    public int countPhotos(long categoryId, int zone) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_photo WHERE album_category_id = ? AND zone = ? AND status = 0",
                Integer.class, categoryId, zone);
        return n == null ? 0 : n;
    }

    /** 删类别：照片退回未归类，照片本身不动。 */
    public int clearPhotoCategory(long categoryId) {
        return jdbc.update("UPDATE t_photo SET album_category_id = NULL WHERE album_category_id = ?", categoryId);
    }
}
