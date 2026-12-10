# 網站資料規格

所有資料採 UTF-8 JSON，根層含 `schemaVersion: 1`。執行 `npm run build` 會驗證結構、路徑、日期、下載連結與圖片；成品僅包含已發布角色、已發布版本與它們引用的圖片。未知的結構版本及額外欄位視為輸入錯誤。新增不相容欄位時應先更新網站、管理工具及遷移程式，並保留舊資料的讀取測試。現有 v1 欄位的語意及 ID 應保留。

| 資料檔 | 欄位 |
| --- | --- |
| `site-config.json` | `siteUrl` 為公開 HTTPS 網址，可含專案子路徑。 `discordUrl` 為官方 Discord 邀請。圖片欄位為 `studioLogo`、`linkLogo`、`kikiLogo`、`linkHero`。 |
| `characters.json` | `characters` 為角色物件陣列，`series` 為選填的系列陣列。 |
| `changelog.json` | `releases` 為發布紀錄陣列。 |
| `downloads.json` | `toolkit` 包含 `name`、`version`、`date`、`description`、`downloadUrl`。 |
| `guide.json` | `sections` 為有序陣列，各項有 `title` 和 `paragraphs` 字串陣列。 |

## 主要與備用下載網址

- 角色、Character Studio 和其他工具包沿用 `downloadUrl`。可加 `googleDriveUrl`。舊資料將 Drive 網址放在 `downloadUrl` 時，按鈕仍可正常下載。
- 獨立下載中心每個版本的 `installer` 和 `portable` 物件各用 `url` 及選填的 `googleDriveUrl`。每個欄位可個別留空，公開的下載檔必須至少有一個有效網址。
- `googleDriveUrl` 須為 HTTPS 的 Google Drive 個別檔案分享連結。只有備用連結時，原本的下載按鈕使用該網址。下載中心以預設收合的小字區塊呈現備用下載。隱藏工具包、未發布版本及未公開下載檔的備用網址不進入建置成品。

## 社群分享預覽設定

`site-config.json` 與 `download-center.json` 分別接受可省略的 `sharePreview`。欄位為 `title`、`description`、`brand`、`color`（六位 HEX）、`cover`（PNG 或 JPEG 的雜湊素材路徑）、`width` 和 `height`（實際像素），以及可省略的 `favicon`（圖片素材路徑）。分頁圖示預設採用官網的 MofuStudio LOGO 或下載中心的 MofuLink LOGO。尚未提供封面時，`cover` 為空字串、寬高為 0，HTML 省略圖片相關 Meta。建置會驗證圖檔的雜湊和尺寸，並以正式 Pages 網址組合公開 HTTPS 圖片網址。分享設定放在對應的資料檔，兩站發布可以分開處理。

## 網站外觀

`site-config.json` 可加入 `appearance`。三個網站共用以下設定。未填寫時沿用清松手寫體 3 號、自動字重、原字距及原字級。

| 欄位 | 格式 |
| --- | --- |
| `font` | `jason`、`genjyuu` 或 `xiaolai`。 |
| `weight` | 整數。0 依原版面層級。清松手寫體 3 號及小賴字體可選原生 400，源柔圓體可選原生 500 或 700。 |
| `spacing` | 整數 -2 至 4，每格為 0.01 em。 |
| `size` | 整數 90 至 110，代表相對於原字級的百分比。 |

靜態建置只公開選定字體所需的 WOFF2 及授權。私人管理工具使用官網原始碼中的全部核准字體做本機預覽。

## AI 智慧輔助

`ai-features.json` 使用版本 1，包括 `category` 與 `features`。

| 欄位 | 意義 |
| --- | --- |
| `category.name`、`category.icon`、`category.summary` | 主分類名稱、可選圖片路徑及首頁簡介。空圖示保留原菱形。 |
| `category.highlights`、`category.exploreLabel` | 功能介紹頁主卡片的功能特點，依陣列順序顯示。探索按鈕文字可編輯。 |
| `features[].id`、`order` | 唯一且穩定的 ID。非負整數排序，同值按 ID 排列。 |
| `features[].name`、`summary`、`description`、`icon` | 功能名稱、簡介、每行一項的詳細功能特點，以及可選圖片路徑。 |
| `features[].published`、`draft` | 只有選為公開且未標為草稿的功能及其必要圖片會發佈。草稿旗標可省略。 |

建置會在 MofuLink 首頁與功能介紹頁產生 CSS 雜湊版本，以及由 JavaScript 與公開 AI 資料共同決定的版本。瀏覽器以相同資料版本參數讀取 AI JSON。純資料發布可更新版本，前台程式碼會沿用。

## 角色

| 欄位 | 意義 |
| --- | --- |
| `id` | 穩定且唯一，格式為 `[a-z0-9][a-z0-9_-]{0,63}`。角色詳情使用此 ID。角色 ZIP 同 ID 更新沿用。缺少明確 ID 的舊包由管理工具依舊識別名稱產生穩定網站 ID，小紫音沿用 `shion`。 |
| `name`、`englishName`、`species` | 中文名稱、英文名稱與種族。中文名稱必填。舊資料可缺少英文欄位。 |
| `rolePosition`、`personality`、`description` | 角色定位、性格與完整純文字人物介紹。定位及性格可省略或留空，介紹保留段落換行。 |
| `color` | 六位十六進位主題色，例如 `#b08cc8`。 |
| `version`、`fileSize` | 角色版本字串及整數位元組數。缺值可使用空字串及 0，既有值照常保留。 |
| `downloadUrl` | 個別 Google Drive ZIP 分享 HTTPS 網址。未提供時可留空，圖鑑與詳情顯示待提供。 |
| `cover` | 角色封面檔案。空字串呈現預留區域。 |
| `showcase` | 第一階段展示圖欄位。舊資料及圖片保留，新版角色頁使用封面。 |
| `order`、`published` | 非負排序值，升冪排序。同值依 ID 排列。 `published` 為布林值。 |

系列記錄包含唯一且穩定的 `id`、中文 `name`、英文 `englishName`、非負整數 `order` 與布林 `published`。角色的選填 `seriesId` 必須對應同檔的系列 ID；未指定時保留為未分類。舊資料可省略 `series`。隱藏系列與其角色不進入公開成品；已公開的未分類角色仍可查看。

## 版本與下載

版本紀錄含 `version`、`date`、`title`、`added`、`improved`、`fixed`、`published`。更新內容是字串陣列；版本紀錄依發布日期由新到舊。日期格式採 `YYYY-MM-DD`。工具包下載網址未提供時可留空；提供時須填工具包版本及日期。

下載使用 `https://drive.google.com/file/d/<ID>/view` 或帶單一檔案 ID 的 Drive `/open`、`/uc` 分享格式。公開資料僅適用角色 ZIP 和工具包。資料檢查能驗證網址格式，公開分享權限應用無痕視窗另行確認。公開文字欄位採純文字。

## 獨立下載中心

`download-center.json` 的版本、產品、可見性及連結規格見 [下載中心交接](../DOWNLOAD-CENTER.md)。

## 圖片

新上傳的品牌圖、首頁主視覺及角色封面共用 PNG、WebP、JPG／JPEG／JFIF、BMP、靜態 GIF。管理工具依檔案內容辨識格式。網站繼續使用 `media/<公開圖檔 SHA-256>.<png|jpg|gif|webp>`。JPEG 類使用 `.jpg` 並保留原始位元組。BMP 無損轉為 PNG，原始 BMP 保留在管理工具及本機備份中。圖鑑以固定 3:4 顯示框完整置中原圖。

## 介面展示與常見問題

`data/experience.json` 由 MofuLink 首頁、使用指南與獨立下載中心共用。Manager 的「介面展示」頁籤可管理此資料。啟用的互動需同時具備桌寵原始立繪、對話框素材、表情與台詞。視窗介紹可先保留文字，取得實際 Windows 截圖後再上傳。圖片使用現有的內容雜湊路徑。網站建置過濾停用項目及圖片；FAQ 與體驗區塊可分別啟用。發布 FAQ 前，請核對實際發送的 Windows 檔案、簽章、SHA-256 與警告類型。

新增的程式展示位於 `mofulink/showcase/`。`experience.json` 的視窗仍可使用原有 `image`，亦可加入 `caption`、`highlights` 以及 `images`。圖集項目使用 `{image, caption}`。`ai-features.json` 主分類可設定主圖片及其說明，各個公開功能可填寫主圖片、多圖和功能特色。所有圖片仍引用舊的 SHA-256 資源路徑。

AI 功能的 `overviewHighlights` 獨立提供給功能介紹彈窗，每項最多 300 字。程式展示彈窗使用原有的 `summary`、`description`、`highlights` 與圖集。舊資料可省略 `overviewHighlights`，並在 Manager 的「功能介紹彈窗」區塊補上簡短條列。

`guide.json` 的 `sections` 保留舊的 `title`、`paragraphs`。可用 `id`、`order`、`published` 及 `topics` 管理雙層指南。教學項目支援 `paragraphs`、`steps`、`notes` 及 `images`。隱藏分類及教學不會進入公開建置。Windows 安全性警告使用獨立 FAQ 的已驗證處理文字，並在指南教學中保留可編輯補充內容。`changelog.json` 改由獨立下載中心讀取，舊紀錄沒有 `order` 時仍依日期及版本顯示。

## GitHub Releases 下載

主程式、角色及工具包各自允許指定公開儲存庫的 `/releases/download/` 連結，並保留原來的 Google Drive 個別檔案連結與可驗證的外部 HTTPS 網址。`downloads.json` 可用 `toolkitHidden` 隱藏原 Character Studio，以及用 `toolkits` 公開其他工具包。網站建置會排除隱藏工具包的下載連結。

角色詳細頁可從 `characters.json` 的個別角色 `images` 加入展示圖片及說明。封面放在圖集第一張。舊版 `showcase` 欄位僅保留資料相容性，網站不會顯示該欄位。

`experience.json` 可選擇提供 `kikiWindows`，使用與 `windows` 相同的展示格式，僅在 MofuKiki 頁面顯示已啟用項目。此設定與 MofuLink 介面展示相互獨立。
