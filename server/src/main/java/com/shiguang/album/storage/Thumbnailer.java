package com.shiguang.album.storage;

import com.shiguang.album.common.BizException;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;

/**
 * 缩略图：等比缩到指定宽度，统一转 JPEG，透明底填白。
 * 只用 JDK 自带的 ImageIO，不引第三方库。
 */
public final class Thumbnailer {

    private static final Set<String> ALLOWED_FORMATS = Set.of("jpeg", "jpg", "png", "gif");

    public record Meta(int width, int height, byte[] thumb) {
    }

    private Thumbnailer() {
    }

    public static Meta read(byte[] src, int maxWidth) throws IOException {
        BufferedImage img = decodeValidImage(src);
        int w = img.getWidth();
        int h = img.getHeight();
        int tw = Math.min(maxWidth, w);
        int th = Math.max(1, (int) Math.round(h * (tw * 1.0 / w)));

        BufferedImage out = new BufferedImage(tw, th, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, tw, th);
        g.drawImage(img, 0, 0, tw, th, null);
        g.dispose();

        return new Meta(w, h, toJpeg(out));
    }

    private static BufferedImage decodeValidImage(byte[] src) throws IOException {
        try (ImageInputStream iis = ImageIO.createImageInputStream(new ByteArrayInputStream(src))) {
            if (iis == null) {
                throw new BizException("不是有效的图片文件");
            }
            Iterator<ImageReader> readers = ImageIO.getImageReaders(iis);
            if (!readers.hasNext()) {
                throw new BizException("不是有效的图片文件");
            }
            ImageReader reader = readers.next();
            try {
                String fmt = reader.getFormatName().toLowerCase(Locale.ROOT);
                if (!ALLOWED_FORMATS.contains(fmt)) {
                    throw new BizException("只支持 JPG、PNG、GIF 格式的图片");
                }
                reader.setInput(iis, true, true);
                BufferedImage img = reader.read(0);
                if (img == null || img.getWidth() <= 0 || img.getHeight() <= 0) {
                    throw new BizException("不是有效的图片文件");
                }
                return img;
            } finally {
                reader.dispose();
            }
        }
    }

    private static byte[] toJpeg(BufferedImage img) throws IOException {
        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("jpg");
        if (!writers.hasNext()) {
            throw new IOException("没有 JPEG 编码器");
        }
        ImageWriter writer = writers.next();
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        try (MemoryCacheImageOutputStream mos = new MemoryCacheImageOutputStream(bos)) {
            writer.setOutput(mos);
            ImageWriteParam param = writer.getDefaultWriteParam();
            if (param.canWriteCompressed()) {
                param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                param.setCompressionQuality(0.82f);
            }
            writer.write(null, new IIOImage(img, null, null), param);
        } finally {
            writer.dispose();
        }
        return bos.toByteArray();
    }
}
