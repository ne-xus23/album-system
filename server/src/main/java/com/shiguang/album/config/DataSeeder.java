package com.shiguang.album.config;

import com.shiguang.album.auth.PasswordUtil;
import com.shiguang.album.domain.Category;
import com.shiguang.album.domain.Photo;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.AlbumRepository;
import com.shiguang.album.repository.CategoryRepository;
import com.shiguang.album.repository.CommentRepository;
import com.shiguang.album.repository.PhotoRepository;
import com.shiguang.album.repository.UserRepository;
import com.shiguang.album.storage.StoragePort;
import com.shiguang.album.storage.Thumbnailer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * 首次启动写入管理员、默认类别、演示普通账号及一本公开示例相册，省得现场演示时库是空的。
 */
@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final UserRepository users;
    private final CategoryRepository categories;
    private final AlbumRepository albums;
    private final PhotoRepository photos;
    private final CommentRepository comments;
    private final StoragePort storage;
    private final String adminEmail;
    private final String adminPassword;
    private final String demoEmail;
    private final String demoPassword;
    private final String demoNickname;
    private final boolean seedDemoAlbum;
    private final int thumbWidth;

    public DataSeeder(UserRepository users, CategoryRepository categories,
                      AlbumRepository albums, PhotoRepository photos,
                      CommentRepository comments, StoragePort storage,
                      @Value("${album.seed.admin-email}") String adminEmail,
                      @Value("${album.seed.admin-password}") String adminPassword,
                      @Value("${album.seed.demo-email:test@a.com}") String demoEmail,
                      @Value("${album.seed.demo-password:123456}") String demoPassword,
                      @Value("${album.seed.demo-nickname:小毛}") String demoNickname,
                      @Value("${album.seed.demo-album:true}") boolean seedDemoAlbum,
                      @Value("${album.upload.thumb-width:480}") int thumbWidth) {
        this.users = users;
        this.categories = categories;
        this.albums = albums;
        this.photos = photos;
        this.comments = comments;
        this.storage = storage;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
        this.demoEmail = demoEmail;
        this.demoPassword = demoPassword;
        this.demoNickname = demoNickname;
        this.seedDemoAlbum = seedDemoAlbum;
        this.thumbWidth = thumbWidth;
    }

    @Override
    public void run(org.springframework.boot.ApplicationArguments args) {
        User admin = users.findByEmail(adminEmail.toLowerCase()).orElseGet(() -> {
            long id = users.insert(adminEmail.toLowerCase(), "管理员",
                    PasswordUtil.hash(adminEmail.toLowerCase(), adminPassword), 1);
            log.info("已创建管理员 {} / {}", adminEmail, adminPassword);
            return users.findById(id).orElseThrow();
        });

        List<Category> existingCats = categories.findAll();
        if (existingCats.isEmpty()) {
            List<String> defaults = List.of("风景", "人像", "校园", "旅行");
            for (int i = 0; i < defaults.size(); i++) {
                categories.insert(defaults.get(i), i + 1);
            }
            log.info("已写入默认类别");
        } else if (existingCats.stream().anyMatch(c -> c.sortNo() <= 0)) {
            for (int i = 0; i < existingCats.size(); i++) {
                Category c = existingCats.get(i);
                int targetSort = i + 1;
                if (c.sortNo() != targetSort) {
                    categories.rename(c.id(), c.name(), targetSort);
                }
            }
            log.info("已将既有类别按顺序重排为 1..{}", existingCats.size());
        }

        if (!seedDemoAlbum) {
            return;
        }

        String demoMail = demoEmail.toLowerCase();
        User demo = users.findByEmail(demoMail).orElseGet(() -> {
            long id = users.insert(demoMail, demoNickname, PasswordUtil.hash(demoMail, demoPassword), 0);
            log.info("已创建演示账号 {} / {}", demoMail, demoPassword);
            return users.findById(id).orElseThrow();
        });

        if (albums.findByOwner(demo.id()).isEmpty() && albums.findPublic(null).isEmpty()) {
            seedPublicSample(demo, admin);
        }
    }

    private void seedPublicSample(User owner, User commenter) {
        try {
            Long catId = categories.findByName("风景").map(Category::id)
                    .or(() -> categories.findAll().stream().findFirst().map(Category::id))
                    .orElse(null);
            LocalDateTime now = LocalDateTime.now();
            long albumId = albums.insert(owner.id(), "校园樱花季", catId, 1, now);

            byte[] imgBytes = loadSampleImage();
            Thumbnailer.Meta meta = Thumbnailer.read(imgBytes, thumbWidth);
            LocalDate d = LocalDate.now();
            String fileKey = "%d/%02d/%s.jpg".formatted(d.getYear(), d.getMonthValue(),
                    UUID.randomUUID().toString().replace("-", ""));
            String thumbKey = "%d/%02d/%s.jpg".formatted(d.getYear(), d.getMonthValue(),
                    UUID.randomUUID().toString().replace("-", ""));
            storage.put(fileKey, imgBytes, "image/jpeg");
            storage.put(thumbKey, meta.thumb(), "image/jpeg");

            long photoId = photos.insert(new Photo(null, albumId, owner.id(), fileKey, thumbKey,
                    "随园樱花.jpg", imgBytes.length, meta.width(), meta.height(), null, 0, null, now));
            albums.addPhotoCount(albumId, 1);
            albums.updateCover(albumId, photoId, now);

            comments.insert(photoId, commenter.id(), null, "欢迎来到拾光相册，公开相册里的照片大家都可以互相评论。");
            log.info("已写入公开示例相册「校园樱花季」");
        } catch (Exception e) {
            log.warn("写入公开示例相册失败，跳过：{}", e.getMessage());
        }
    }

    private byte[] loadSampleImage() throws IOException {
        ClassPathResource res = new ClassPathResource("static/img/sakura.jpg");
        if (res.exists()) {
            try (var in = res.getInputStream()) {
                return in.readAllBytes();
            }
        }
        BufferedImage img = new BufferedImage(800, 520, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setPaint(new GradientPaint(0, 0, new Color(238, 198, 214), 800, 520, new Color(163, 196, 236)));
        g.fillRect(0, 0, 800, 520);
        g.dispose();
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", bos);
        return bos.toByteArray();
    }
}
