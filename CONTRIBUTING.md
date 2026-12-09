# 参与贡献

先读 `AGENTS.md`（人和 Agent 用同一份规则）。提交前：

1. `npx tsc -p .` 通过
2. `npm run harness` 没有退步；如果你有意让页面变好，运行 `npm run harness -- --baseline` 并在 PR 里写明原因
3. 改了组件：`npm run build`，起一个静态服务，`npm run harness -- --render`，所有页面无障碍 0 违规
4. 新组件要有：catalog 定义、中文说明和示例（`src/views/galleryCopy.ts`）、键盘操作、读屏标注

不接受：渐变装饰、emoji 标题、营销腔文案、只为了“好看”的动画。规则会拦下它们，请不要为了通过而加白名单。
