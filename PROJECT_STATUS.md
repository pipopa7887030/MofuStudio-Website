# MofuStudio Website 專案狀態

## 已完成

- GitHub Pages 靜態網站及專案子路徑，開發資料和公開輸出分離。
- 官網八個固定頁面的 Chromium 驗收，另用隔離資料驗收角色詳情、排序、搜尋、隱藏、角色 ZIP 連結和放大對話框。
- Chromium 已在 1440、768、390 像素寬度逐頁檢查。四種 GPT 指令、空白欄位、剪貼簿、ChatGPT 開啟及收合功能通過。
- Node.js 四項測試及正式空白資料建置通過。測試角色、測試版本及測試連結僅存在於隔離的驗收環境。

## 交付界線

- 正式品牌圖像、角色資料、Discord 及 Drive 分享網址留有對應欄位。使用指南保留已知說明和待補文件的項目。
- 真實 Google Drive 權限與 GitHub Pages 線上部署需待設定後驗證。網站建置輸出位於 `dist/`。

## GitHub 部署

官網程式提交 `6a4fc38` 已推送至公開儲存庫。GitHub Actions 的測試及建置通過，Pages 設定步驟因尚未啟用 Pages 而失敗。整合的啟用請求回傳 HTTP 403，請由有管理權限的帳戶完成設定後重新部署。 [首次部署紀錄](https://github.com/pipopa7887030/MofuStudio-Website/actions/runs/47487011962)
