// Wording for the report, the fix request, the bookmarklet panel and the batch index, in the three base languages.
// Plain data: placeholders are {n}, {l}, {s}; fill() replaces them. Other languages live in ./locales/*.json
// and fall back to English key by key (see ./index.ts).

export const REPORT = {
  zh: {
    errors: "个错误", warns: "个警告", notes: "个提示", kind: "页面类型", none: "没有发现问题。", all: "全部问题", fixFirst: "先修这几条", good: "已经做对的", skipped: "这次没有检查的",
    level: { error: "错误", warn: "警告", note: "提示" }, cols: ["级别", "类别", "位置", "问题", "怎么改", "标准"], page: "整页", title: "组UI 检查",
    cat: { data: "数据", a11y: "无障碍", mobile: "手机", content: "占位内容", copy: "文案", design: "排版", layout: "布局", aiTell: "AI 味", structure: "结构", pattern: "好页面样本", business: "顾客要找的信息", law: "法规", launch: "上线前完整性" },
    skip: {
      foreign: "结构和布局规则：页面用了 {n} 种目录外组件（{l}），只做通用的文字、数据和无障碍属性检查",
      noData: "数据检查：页面里没有数据（state.data），数字无法核对",
      noKind: "好页面样本：看不出是哪类页面（列表、周报、看板、官网、分步），没有对照",
      render: "渲染后的检查（对比度、字号、手机宽度）：需要把页面渲染出来，用网址检查跑",
      a2ui: "A2UI 转换时有 {n} 个组件无法对应：{l}",
      renderedData: "数据口径：渲染后的页面看不到数据来源，只核对了页面上能看到的数字（合计、占比、日期、币种）",
      renderedPattern: "好页面样本：需要页面结构，网址检查只看得到渲染结果",
      noMobile: "手机宽度：这次没有检查",
      lintZh: "",
      manual: "读屏软件的真实朗读：已经实际按过 Tab、打开过菜单和弹窗、按过 Esc，但读屏念出来是否通顺仍需真人试",
      noInteract: "键盘和弹窗的实际操作：这次没有做",
    },
    patternMiss: "好页面通常这样做，这页还没有：{s}", patternRef: "参照：{s}",
  },
  en: {
    errors: "errors", warns: "warnings", notes: "notes", kind: "page type", none: "No problems found.", all: "All findings", fixFirst: "Fix these first", good: "Already right", skipped: "Not checked this time",
    level: { error: "Error", warn: "Warning", note: "Note" }, cols: ["Level", "Category", "Where", "Problem", "How to fix", "Standard"], page: "whole page", title: "KumiUI check",
    cat: { data: "Data", a11y: "Accessibility", mobile: "Phone", content: "Placeholder", copy: "Copy", design: "Typography", layout: "Layout", aiTell: "AI look", structure: "Structure", pattern: "Good-page pattern", business: "What customers look for", law: "Law", launch: "Launch readiness" },
    skip: {
      foreign: "Structure and layout rules: the page uses {n} components outside our catalog ({l}); only the generic text, data and accessibility-attribute checks ran",
      noData: "Data: the page carries no data (state.data), so numbers could not be verified",
      noKind: "Good-page patterns: could not tell the page type (list, weekly report, dashboard, landing page, steps)",
      render: "Rendered checks (contrast, font sizes, phone width): render the page and run the URL check",
      a2ui: "{n} A2UI components could not be mapped: {l}",
      renderedData: "Data definitions: a rendered page does not show where numbers come from; only visible numbers were checked (totals, shares, dates, currencies)",
      renderedPattern: "Good-page patterns: need the page structure; a URL check only sees the rendered result",
      noMobile: "Phone width: not checked this time",
      lintZh: "Rules specific to KumiUI components report in Chinese for now",
      manual: "Real screen-reader output: the check pressed Tab, opened menus and dialogs and pressed Esc, but whether it reads well still needs a person",
      noInteract: "Keyboard and dialog operation: not done this time",
    },
    patternMiss: "Good pages usually do this; this one does not yet: {s}", patternRef: "Reference: {s}",
  },
  ja: {
    errors: "件のエラー", warns: "件の警告", notes: "件のヒント", kind: "ページの種類", none: "問題は見つかりませんでした。", all: "すべての問題", fixFirst: "まず直すもの", good: "できていること", skipped: "今回チェックしていないもの",
    level: { error: "エラー", warn: "警告", note: "ヒント" }, cols: ["レベル", "分類", "場所", "問題", "直し方", "規格"], page: "ページ全体", title: "組UI チェック",
    cat: { data: "データ", a11y: "アクセシビリティ", mobile: "スマホ", content: "ダミー内容", copy: "文言", design: "文字組み", layout: "レイアウト", aiTell: "AIっぽさ", structure: "構造", pattern: "良いページの型", business: "お客様が探す情報", law: "法令", launch: "公開前チェック" },
    skip: {
      foreign: "構造・レイアウトのルール：カタログ外のコンポーネントが {n} 種類（{l}）あるため、汎用の文言・データ・属性チェックのみ実施",
      noData: "データ：ページにデータ（state.data）がなく、数字を照合できない",
      noKind: "良いページの型：ページの種類（一覧、週報、ダッシュボード、LP、ステップ）が判別できない",
      render: "描画後のチェック（コントラスト、文字サイズ、スマホ幅）：ページを描画して URL チェックを実行",
      a2ui: "A2UI の変換で対応できないコンポーネントが {n} 個：{l}",
      renderedData: "データの定義：描画後のページでは出所が見えないため、画面上の数字（合計、割合、日付、通貨）だけを確認",
      renderedPattern: "良いページの型：ページ構造が必要。URL チェックでは描画結果しか見えない",
      noMobile: "スマホ幅：今回はチェックしていない",
      lintZh: "組UI 固有コンポーネントのルールは現在中国語のみ",
      manual: "実際の読み上げ：Tab 移動・メニューとダイアログの開閉・Esc は実際に操作して確認済み。読み上げの自然さは人が試すこと",
      noInteract: "キーボードとダイアログの実操作：今回は行っていない",
    },
    patternMiss: "良いページはこうしているが、このページはまだ：{s}", patternRef: "参考：{s}",
  },
};

export const PROMPT = {
  zh: { head: "请修改这个页面。只改下面列出的问题，其余的设计、文案和功能保持不变：", at: "位置", how: "改法",
        tail: "改完请确认：用键盘按 Tab 能走到每个可以操作的东西，并且看得见焦点在哪里；弹窗打开时焦点在弹窗里，按 Esc 能关；手机宽度（390px）下页面不会横向滚动。",
        more: "另外还有 {n} 个较小的问题，先改完这些再检查一次。" },
  en: { head: "Please fix this page. Change only the problems listed below and keep the rest of the design, copy and behaviour as it is:", at: "Where", how: "Fix",
        tail: "When done, make sure: Tab reaches every control and the focus is always visible; when a popup opens, focus is inside it and Esc closes it; at phone width (390px) the page does not scroll sideways.",
        more: "There are {n} smaller issues as well; fix these first, then check again." },
  ja: { head: "このページを修正してください。以下の問題だけを直し、それ以外のデザイン・文言・動作は変えないでください：", at: "場所", how: "直し方",
        tail: "修正後に確認してください：Tab キーで操作できるすべての要素に移動でき、フォーカスが常に見えること。ポップアップを開くとフォーカスが中に入り、Esc で閉じること。スマホ幅（390px）で横スクロールしないこと。",
        more: "ほかに小さな問題が {n} 件あります。まずこれらを直してから、もう一度チェックしてください。" },
};

export const PANEL = {
  zh: { title: "KumiUI 页面检查", running: "正在检查这个页面…一般 10–30 秒。", errors: "错误", warns: "警告", notes: "提示", top: "先改这几条", copy: "复制给 AI 的修改要求", copied: "已复制。贴给你用的 AI（Claude、ChatGPT、Lovable…）就行。", md: "下载完整报告", close: "关闭", again: "再查一次", none: "没有发现错误或警告。", skipped: "这次没查：", failed: "检查没能完成：", where: "位置", fix: "改法", pass: "通过", fail: "没通过", privacy: "检查在你的浏览器里完成，页面内容不会上传。" },
  ja: { title: "KumiUI ページチェック", running: "このページをチェックしています…通常 10〜30 秒です。", errors: "エラー", warns: "警告", notes: "ヒント", top: "まず直すもの", copy: "AI への修正依頼をコピー", copied: "コピーしました。お使いの AI（Claude、ChatGPT、Lovable など）に貼り付けてください。", md: "レポートをダウンロード", close: "閉じる", again: "もう一度", none: "エラーや警告は見つかりませんでした。", skipped: "今回チェックしていないもの：", failed: "チェックを完了できませんでした：", where: "場所", fix: "直し方", pass: "合格", fail: "不合格", privacy: "チェックはブラウザ内で行われ、ページの内容は送信されません。" },
  en: { title: "KumiUI page check", running: "Checking this page… usually 10–30 seconds.", errors: "errors", warns: "warnings", notes: "notes", top: "Fix these first", copy: "Copy the fix request for your AI", copied: "Copied. Paste it into the AI you use (Claude, ChatGPT, Lovable…).", md: "Download the full report", close: "Close", again: "Check again", none: "No errors or warnings found.", skipped: "Not checked this time:", failed: "The check could not finish:", where: "Where", fix: "Fix", pass: "Passed", fail: "Not passed", privacy: "The check runs in your browser; the page is not uploaded." },
};

export const BATCH = {
  en: { prepared: "Prepared by", title: "Site check", site: "Site", errors: "Errors", warns: "Warnings", notes: "Notes", report: "Report", failed: "Could not check", note: "Automated checks find many common problems but not all of them; this is not a legal compliance certificate." },
  zh: { prepared: "制作方", title: "网站检查", site: "网站", errors: "错误", warns: "警告", notes: "提示", report: "报告", failed: "没能检查", note: "自动检查能发现很多常见问题，但不是全部；这不是法律合规证明。" },
  ja: { prepared: "作成", title: "サイトチェック", site: "サイト", errors: "エラー", warns: "警告", notes: "ヒント", report: "レポート", failed: "チェックできませんでした", note: "自動チェックは多くの一般的な問題を見つけますが、すべてではありません。法令適合の証明ではありません。" },
};
