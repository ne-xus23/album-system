/* 拾光相册 · 云端连接参数
 *
 * 这三个值是云服务控制台发的「公开配置」，本来就是给前端用的，放仓库里没问题：
 * publishableKey 只用来标识是哪个应用，本身不带权限；真正的门禁在服务端按域名校验。
 * 换应用/换环境时，从这里一处改。
 */
window.SHIGUANG_CLOUD = {
  endpoint: "https://shiguang-album-08195.app.workbuddy.host",
  oauthRelayBaseUrl: "https://www.workbuddy.cn/v2/as/genie-baas/oauth",
  publishableKey: "wbpk_B0Yr1tR5AikD5pA5MiZOcX_V2H5W9MnTdnQUO5lpqiPk2eKuyo5apJc",
  /* 单机演示版页面上会挂这个链接，引导到能跨设备共享的那一份 */
  liveUrl: "https://shiguang-album-08195.app.workbuddy.host/?sharecode=QRYE4NG32J"
};
