# 安全

- 密钥只放在 `.env` / Worker secrets，从不发给浏览器。
- 连接器默认只读；写回需要在 `kumi.sources.json` 声明表单和允许的列，并设置 `KUMI_ALLOW_WRITES=1`。
- 浏览器只能按 id 选择数据源，不能传地址、请求头或查询语句。

## 谁能调用服务端

| 运行方式 | 默认 | 需要什么 |
| --- | --- | --- |
| `npm run server`（本机） | 只监听 127.0.0.1。只接受发给 localhost 的请求，并拒绝其他网站发来的跨站请求，所以恶意网页跨站提交和 DNS rebinding 都打不进来 | 不需要口令 |
| `KUMI_HOST=0.0.0.0`（局域网 / 服务器） | 除 `/api/status` 外全部拒绝，直到设置访问口令 | `KUMI_ACCESS_TOKEN`；前端第一次会提示输入，只存在当前标签页 |
| Cloudflare Workers | 同上：没有口令就全部拒绝 | `npx wrangler secret put KUMI_ACCESS_TOKEN` |
| 付费检查接口 `/api/v1/*` | 一直按 API key 计费和限流 | `KUMI_API_KEYS` |

- 反向代理改写了 Host 时，把对外地址写进 `KUMI_PUBLIC_ORIGIN`（例如 `https://kumi.example.com`）。
- 访问口令按 SHA-256 比较，不写进数据库，也不出现在日志里。
- 人工判断是校准评审的唯一依据，所以写判断的接口和其他接口一样受口令保护。

## 网址检查

- 页面检查（`src/check/page/`，命令行、MCP 的 `check_url`、网页版）只接受 http(s) 网页和本机 HTML 文件。上传的页面只在沙盒里打开（假地址 + 内容安全策略：不能 fetch、XHR、WebSocket、iframe，图片样式字体只能来自公网）。网页版输入的网址只接受公网地址：先按名字拒绝本机和内网；Node 上浏览器的每个连接（包括跳转、WebSocket）都经过出站代理，代理只解析一次域名、只连公网地址，所以跳转到内网、连本机端口、DNS 重绑定都过不去。每次检查有时限，卡死的页面到点就停。这些攻击都写在 `npm run test:attack` 里。
- 让别人也能用这个检查时（比如放到服务器上），设置 `KUMI_URLCHECK_PUBLIC_ONLY=1`：本机文件、内网、本机和链路本地地址全部拒绝，跳转和页面里加载的子资源也一样。
- 命令行检查网址时默认也走这一套（出站代理 + 只连公网），和 `batch` 一致；要查自己机器上的开发服务器或内网地址，加 `--allow-local`。
- 什么算“不是公网地址”，只有一份判断：`src/check/page/addr.ts`。出站代理、Node 的请求过滤、Workers 的网址检查都用它，所以三处不会各写一套而慢慢走样。同一个地址有多种写法（`::ffff:127.0.0.1`、`::ffff:7f00:1`、`0:0:0:0:0:ffff:127.0.0.1`、6to4 的 `2002:7f00:1::`、NAT64 的 `64:ff9b::`），都会解析成同一个地址再判断；解析不了的一律拒绝。`npm run test:attack` 里有一张地址表专门测它。

## 书签检查加载的是远程脚本

把「KumiUI 检查」书签点开时，当前页面会加载 `https://cdn.jsdelivr.net/gh/nekonotego/KumiUI@cli/kumi-check.js`（`src/views/GateView.tsx` 的 `BOOKMARKLET_SRC`）并在那个页面里运行。这意味着：

- 能改 `cli` 分支的人（仓库写权限、CI 的 token），以及 jsDelivr 本身，就能在用户点书签的任何页面上执行脚本，包括用户已登录的后台。
- 指向的是分支而不是固定版本，没有 subresource integrity（SRI）；jsDelivr 对分支缓存约 12 小时，所以坏脚本和修好之后的脚本都要约 12 小时才铺开。

缓解和取舍：书签脚本不发送任何网络请求（检查全在本地做，页面内容不上传，见 `src/check/page/inpage.ts`），仓库的写权限只有运营者，CI 只在 main 的 CI 通过后才重建 `cli`。要去掉这层信任，可以把脚本固定到某个提交并加 SRI（每次发布都要重新拖一次书签），或者从自己部署的域名提供这个文件；目前为了“更新能自动到达老书签”没有这么做。命令行和 MCP 不加载远程脚本，介意的人用命令行。

`npm run test:security` 覆盖上面这些规则，CI 每次都会跑。

发现漏洞请不要开公开 issue，发邮件到仓库 profile 里的地址。

## 账号（KUMI_ACCOUNTS=1）

- 登录由 Better Auth 处理：密码至少 10 个字符、哈希存储；登录每分钟 5 次、注册每分钟 3 次（按来源地址）。来源地址只取别人改不了的头：Cloudflare 的 `cf-connecting-ip`，或 Node 服务器自己从连接上写入的头（客户端发来的同名头会被覆盖），从不信任 `x-forwarded-for`。
- 登录后的访客只能用页面检查（每天有次数上限）和自己的账号、API key；其余接口仍要运营者的访问口令。别的网站发来的登录请求会被拒绝。
- API key 只存 SHA-256，创建时只显示一次；一个账号看不到、也删不了别人的 key。这些都在 `npm run test:accounts` 里。
