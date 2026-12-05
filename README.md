# MofuStudio 官方網站

MofuStudio 的共同品牌入口，包含 MofuLink 官網與獨立的 MofuKiki 開發中頁面。採用 GitHub Pages 靜態構建，Node.js 22 以上可在本機建置，無需安裝網站依賴。

```sh
npm test
npm run build
npm run preview
```

本機預覽連接埠為 3000。使用 `BASE_PATH=/MofuStudio-Website npm run preview` 可模擬 GitHub Pages 專案子路徑。Windows PowerShell 可執行 `$env:BASE_PATH='/MofuStudio-Website'; npm run preview`。根首頁和專案子路徑由相對路徑共用同一份成品。

GitHub Pages 的部署說明位於 [docs/DEPLOY.md](docs/DEPLOY.md)。內容維護規格位於 [docs/DATA.md](docs/DATA.md)，待提供素材列於 [docs/ASSETS.md](docs/ASSETS.md)。[PROJECT_STATUS.md](PROJECT_STATUS.md) 記錄驗收及限制。
