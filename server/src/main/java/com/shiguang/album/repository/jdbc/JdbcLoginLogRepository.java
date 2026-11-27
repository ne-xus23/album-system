package com.shiguang.album.repository.jdbc;

import com.shiguang.album.repository.LoginLogRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;

@Repository
public class JdbcLoginLogRepository implements LoginLogRepository {

    private final JdbcTemplate jdbc;

    public JdbcLoginLogRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void insert(long userId, String ip, String ua) {
        jdbc.update("INSERT INTO t_login_log (user_id, ip, ua, created_at) VALUES (?,?,?,?)",
                userId, trim(ip, 45), trim(ua, 200), Sql.ts(LocalDateTime.now()));
    }

    private String trim(String s, int max) {
        if (s == null) {
            return null;
        }
        return s.length() <= max ? s : s.substring(0, max);
    }
}
