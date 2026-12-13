# yingx sources · jingpai / flixflop / dandanzan / freeok / bilibili（试用）

`jinpai.js` 参考所提供样品的 `type: 3` 模块接口，实现首页推荐、电影/电视剧/综艺/动漫/短剧分类、分页、中文搜索、详情、选集与匿名播放。

数据来自目标网站公开前端使用的服务 `ady.wxojcopfw.com`，请求按前端方式签名。无需复制浏览器 Cookie 或安装额外 JS 依赖。临时视频链接在点击播放时获取，仅选择 `flag: true` 且 `needLogin: false` 的线路。

## 导入与托管

订阅地址：`https://raw.githubusercontent.com/Nshandeshu/yingx-sources/main/tvbox.json`

在影匣中添加上述订阅地址，选择“jingpai · 试用”、“flixflop · 试用”、“dandanzan · 试用”、“freeok · 试用”或“bilibili · 试用”。配置已使用脚本的完整 HTTPS 地址。

如另行托管，将 `tvbox.json` 中的 `api` 改为新位置的 `jinpai.js` 完整 HTTPS 地址，再导入新的 JSON 地址。

这份 JSON 包含 jingpai、flixflop、dandanzan、freeok 和 bilibili。需要与现有订阅合并时，将其中站点对象添加到原配置的 `sites` 数组即可。

`bilibili.js` 接入 B 站公开 UGC 视频，支持热门、全站榜和八个分区榜，中文搜索及分页、分 P、合集和 DASH 音视频。参考 beefreely 3.0.2 保留的网页播放器请求参数，补齐四个 `dm_*` 字段后，已在三个样例取得免登录真实 1080P 视频流；使用 WBI 签名和网站分配的游客标识，不依赖浏览器、登录账号或额外 JS 库。“bilibili · 试用”在视频详情内提供评论链接，无 Cookie 请求评论，支持分页、全文和楼中楼，避免原生评论自动附加游客 Cookie 后提前结束；已有“bilibili · 评论版”保留。具体操作见 [bilibili-notes.md](bilibili-notes.md)。付费番剧、直播和网页弹窗功能未接入。运行 `node verify-bilibili-focus.mjs` 验证真实 1080P、音视频数据和源内评论分页；`node verify-bilibili.mjs` 验证分类与搜索等功能。新的详情评论入口仍需 App 测试。

bilibili 游客搜索可能返回 `v_voucher` 验证要求。验证中同一查询曾成功返回分页结果，也曾触发验证；源遇到此响应会明确提示稍后再试，不将其当作空结果。此限制来自网站，游客模式无法保证持续可搜索。

bilibili 用户已确认真机画质和弹幕正常。列表每个视频只显示一张卡片；选择 **“bilibili · 试用”**，进入视频后在标题下方的资料链接行点击“全部评论 / 最新评论”，支持全文、分页和楼中楼。该行使用 App 的资料链接控件，可能带有“导演”标题。“bilibili · 评论版”的专用页面不展示这些链接，原生评论仍由 App 管理。运行 `node verify-bilibili-navigation.mjs` 检查列表不重复、详情评论链接、服务器游标和分 P 弹幕关联；`node verify-bilibili-focus.mjs` 同时验证真实弹幕数据与 1080P。新入口布局和操作仍需真机验证。

`freeok.js` 使用 FreeOK 的目录、四分类、分页、中文搜索和影片资料，通过详情页提供的 qinghe 链接获取备用选集。仅提供已适配的直连 HLS 和公开分享页线路，不含需要外部解析的腾讯、优酷等线路。没有 qinghe 链接或直连备用线路的影片会提示换片或换源，因此不能保证目录中的每部影片可播。FreeOK 当前 HTTPS 证书过期，目录暂使用 `http://freeok.day`，内容传输不加密；qinghe 页面和视频链接使用 HTTPS。播放时重新获取链接。运行 `node verify-freeok.mjs` 验证此源。

freeok 分享页支持 `dytt-cinema`、`dytt-film`、`dytt-tvs`、`dytt-cine`、`dytt-hot` 五个域名；遇到 HTTP 200 但内容为空的分享页，会尝试末尾带 `/` 的同一页面。验证覆盖电影直连、动漫分享页及三个新增域名的播放清单与首个分片。

`dandanzan.js` 读取 `dandanzan.net` 的公开页面及匿名选集接口，支持电影、电视剧、综艺、动漫、中文搜索及播放。选集按正序显示，点击播放时重新获取地址。当前分类及搜索页面未提供翻页链接，按单页结果返回。每集使用接口返回的首个 HTTPS 视频地址。运行 `node verify-dandanzan.mjs` 验证此源。

`flixflop.js` 使用 flixflop 网站公开的匿名接口，支持七个分类、分类分页、中文搜索、详情及多线路选集。搜索返回网站的单组结果。部分视频线路可能失效或存在地区/网络限制，可在播放页切换线路。运行 `node verify-flixflop.mjs` 验证此源。

## 验证

在本目录执行 `node verify.mjs`。需要 Node 和 Python 3，仅测试工具依赖它们，源脚本本身不依赖。

验证工具在隔离 JavaScript 上下文运行实际源代码，以 Python HTTPS 请求模拟影匣的同步 `req()`，检查摘要计算、五个分类、分页、中文搜索、详情、选集、播放清单和首个视频分片。

这不能替代影匣 App 内的导入、画面解码、拖动和连续播放测试。网站接口、域名及匿名播放权限也可能变化；本版本没有登录或付费线路支持。
