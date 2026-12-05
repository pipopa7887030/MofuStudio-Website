# GitHub Pages 部署與授權

## 第一次部署

1. 確認目標為獨立的 `pipopa7887030/MofuStudio-Website`，並以 GitHub 網站確認其公開可見性。免費 GitHub Pages 的專案網站使用公開儲存庫。
2. 在本機執行 `npm test`、`npm run build`，核對 `dist/` 僅含可公開的資料和圖片。將官網專案提交至該儲存庫的 `main`。依專案的分支保護流程合併。
3. 在儲存庫 **Settings → Pages → Build and deployment** 下選擇 **GitHub Actions**。若組織限制 Actions 或發布環境，請由管理者啟用這兩項權限。
4. 從 **Actions → Deploy GitHub Pages** 檢視 `main` 的工作流程。視需要按 **Run workflow**。部署流程的權限只涵蓋讀取儲存庫與部署 Pages。
5. 從 Pages 設定複製線上網址，核對共同首頁、各產品頁與專案子路徑的資源。公開 Drive 鏈結由使用者提供後，以未登入的無痕視窗驗證。

也可使用 `dist/` 內已建置的靜態檔。若改採其他靜態主機，請上傳整個資料夾的內容及子目錄。

## 管理工具使用的 GitHub 授權

1. 安裝 Git for Windows 並啟用 Git Credential Manager，透過 GitHub 授權有目標儲存庫寫入權限的帳戶。建議先以一般 Git 命令確認存取。
2. 設定 Git 提交者資訊。於終端機執行 `git config --global user.name "你的名稱"` 和 `git config --global user.email "你的 GitHub 提交信箱"`。可使用 GitHub 提供的 noreply 信箱。
3. 第一次部署原始碼之後，開啟私人管理工具的「網站設定」，確認儲存庫與發布分支，儲存後「讀取 GitHub 目前網站」建立遠端基準。
4. 工具的「正式發布」只推送受管理的公開資料與引用圖像，Pages 的建置結果在 GitHub Actions 中檢視。分支保護限制直接推送時，請由儲存庫管理者依既有流程處理。管理工具維持本機修改和備份。

## 角色圖鑑版面驗收

使用 Playwright 與已安裝的 Chromium，在官網目錄執行 `CHROMIUM_EXECUTABLE=/usr/bin/chromium node scripts/gallery-layout-check.mjs <截圖目錄>`。腳本在暫存工作目錄建立測試資料並以專案子路徑開啟網站，核對六種角色數量、四種欄數以及頁面捲動。Manager 完整預覽讀取相同的網站來源，驗收時將「官網原始碼絕對路徑」指向本次相容版本。
