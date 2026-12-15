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
- Workers 上（网页版部署在 Cloudflare 时）不能解析域名，所以另外做了三件事（`server/worker-guard.ts`）：每个请求和响应都看，包括跳转的每一跳（`page.route` 看不到跳转），只要有一跳指向内网或本机名字，就放弃这次检查、不出报告；WebSocket 由我们接住并关掉，不会连到任何服务器；主页面返回 400 以上的状态码时不检查（和 Node 一样）。
- MCP 的 `check` / `check_url` 检查网址时也走出站代理、只连公网。唯一的例外是本机：网址写的是 `localhost`、`127.x` 或 `[::1]` 时，代理额外放行这台机器自己的地址（`addr.ts` 的 `loopbackAddress`），局域网、云元数据地址和其他私有地址照样拒绝——页面里跳到内网、连内网都过不去。要查局域网里的机器，由人在 MCP 服务器的环境里设 `KUMI_ALLOW_LOCAL=1`。远程 MCP（`/api/v1/mcp`）没有这个例外。
- 什么算“不是公网地址”，只有一份判断：`src/check/page/addr.ts`。出站代理、Node 的请求过滤、Workers 的网址检查都用它，所以三处不会各写一套而慢慢走样。同一个地址有多种写法（`::ffff:127.0.0.1`、`::ffff:7f00:1`、`0:0:0:0:0:ffff:127.0.0.1`、6to4 的 `2002:7f00:1::`、NAT64 的 `64:ff9b::`），都会解析成同一个地址再判断；解析不了的一律拒绝。`npm run test:attack` 里有一张地址表专门测它。

## 被检查的页面能影响什么

命令行、MCP 和网页版（Node 和 Workers）的检查脚本（axe 和我们自己的 probes）运行在被检查页面的**另一个 JavaScript 环境**里（Chromium 的 isolated world，浏览器扩展用的同一种机制，`src/check/page/isolate.ts`）：和页面共用 DOM，但不共用 JavaScript。页面改写 `getComputedStyle`、`getBoundingClientRect`、`getAttribute`、`querySelectorAll`、`Array.prototype.push`、`JSON.stringify`、`MutationObserver`、`Object.defineProperty` 只改了它自己那一边，我们的脚本拿到的是浏览器原本的函数（`npm run test:attack` 里有这样一个页面，它的报告必须和不改写的同一页面完全一样）。书签检查例外：它就运行在页面里，做不到这一层。其余措施和剩下的风险：

- axe 用我们自带的一份，注入时交给一个每次随机的全局名字，从不用页面上的 `window.axe`（页面自己定义 `window.axe` 或给它装 getter 都没用）。规则 id 必须是自带 axe-core 的规则（`src/check/page/axe-rules.ts`，`npm run test:attack` 会和安装的 axe-core 对一遍），我们自己的发现必须是词典里有的 id；级别、影响程度只取固定的几个值，计数只取数字，对比度测量只接受一种固定格式，其余一律丢掉。HTML 报告里的每个属性值都转义。
- **给 AI agent 的东西**（修改要求、MCP 的 `check` / `check_url` / `check_page`、Claude Code 的关卡）只含我们自己的话：词典里的说明和改法（页面写的按钮文字、占位文字、字体名等参数一律换成“…”，只有数字和固定格式的参数保留）、规则 id，和只剩结构的位置（标签加最多 3 个 `^[A-Za-z][\w-]{0,11}$` 的 #id / .class，用 ` > ` 或空格连接；带空格的 id、属性值、引号里的文字、过长的自定义标签都去掉）。给人看的报告仍然引用页面原文，方便找到位置。
- **剩下的风险**：页面仍然可以在被检查时改它自己的 DOM（例如认出检查器后把问题元素藏起来），这时报告反映的是它改过的样子；书签检查还可能被页面脚本改写结果、让检查失败，或者在我们的词典范围内伪造问题。所以报告干净不代表页面一定没问题；对别人的页面，报告只能当线索。它做不到的是把自己的话塞进给 agent 的内容里。

## 书签检查加载的是远程脚本

把「KumiUI 检查」书签点开时，当前页面会加载 `https://cdn.jsdelivr.net/gh/nekonotego/KumiUI@cli/kumi-check.js`（`src/views/GateView.tsx` 的 `BOOKMARKLET_SRC`）并在那个页面里运行。这意味着：

- 能改 `cli` 分支的人（仓库写权限、CI 的 token），以及 jsDelivr 本身，就能在用户点书签的任何页面上执行脚本，包括用户已登录的后台。
- 指向的是分支而不是固定版本，没有 subresource integrity（SRI）；jsDelivr 对分支缓存约 12 小时，所以坏脚本和修好之后的脚本都要约 12 小时才铺开。

缓解和取舍：书签脚本不上传页面内容，也不把检查结果发到任何地方（检查全在本地做，见 `src/check/page/inpage.ts`）。它会发出的请求只有两种：报告语言不是中英日时，从同一个地址加载旁边的语言文件 `lang/<code>.js`；检查手机和平板宽度时，在看不见的 iframe 里重新打开当前网址（和你自己刷新页面一样，带着你在这个网站的登录状态；网站不允许被嵌入时跳过这两项）。仓库的写权限只有运营者，CI 只在 main 的 CI 通过后才重建 `cli`。要去掉这层信任，可以把脚本固定到某个提交并加 SRI（每次发布都要重新拖一次书签），或者从自己部署的域名提供这个文件；现在两种都提供：安装页默认给**固定版**书签，地址是 `@bm-<12 位哈希>/kumi-check.js`（CI 给 `cli` 分支的那次提交打的标签，内容不会再变），书签里带 `integrity`（sha384），浏览器在内容不符时拒绝运行；语言文件同样带 SRI。固定版不会自动更新：它会去读 `@cli/pin.json`，有新版本时在面板里提示“有新版本，重新拖一次书签”，只提示，不加载新代码。以前装的 `@cli` 书签照常工作、照常自动更新。命令行和 MCP 不加载远程脚本，介意的人用命令行。

`npm run test:security` 覆盖上面这些规则，CI 每次都会跑。

发现漏洞请不要开公开 issue，发邮件到仓库 profile 里的地址。

## 账号（KUMI_ACCOUNTS=1）

- 登录由 Better Auth 处理：密码至少 10 个字符、哈希存储；登录每分钟 5 次、注册每分钟 3 次（按来源地址）。来源地址只取别人改不了的头：Cloudflare 的 `cf-connecting-ip`，或 Node 服务器自己从连接上写入的头（客户端发来的同名头会被覆盖），从不信任 `x-forwarded-for`。
- 登录后的访客只能用页面检查（每天有次数上限）和自己的账号、API key；其余接口仍要运营者的访问口令。别的网站发来的登录请求会被拒绝。
- API key 只存 SHA-256，创建时只显示一次；一个账号看不到、也删不了别人的 key。这些都在 `npm run test:accounts` 里。
