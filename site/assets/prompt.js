export const MODES = {
  full: ['完整角色製作', '依照工具包建立完整角色，使用我提供的圖片與其他素材，並依規格補齊必要的角色資料。'],
  assets: ['單純素材整理', '依角色包規格整理我提供的素材、檔名、資料夾及必要清單。保留已有的角色設定與台詞。'],
  dialogue: ['專屬台詞製作', '依工具包中的事件及欄位規格製作台詞，保留圖片和其他角色設定。'],
  update: ['現有角色更新', '讀取現有角色 ZIP，只更新我指定的部分，保留原角色 ID 及其餘設定、素材和台詞。']
};

export function makePrompt(mode, fields = {}) {
  const [title, instructions] = MODES[mode] ?? MODES.full;
  const entries = [
    ['角色名稱', fields.name], ['角色種族', fields.species],
    ['角色性格', fields.personality], ['說話風格', fields.voice]
  ];
  const values = entries.map(([label, value]) => {
    const fallback = mode === 'update' || mode === 'assets' ? '保留現有資料，缺少且必要時先向我確認' : '僅在本次製作範圍內依規格協助設計';
    return `- ${label}：${value?.trim() || fallback}`;
  });
  return [
    `請協助製作 MofuLink 角色包｜${title}`,
    '先讀取我上傳的 Character Studio 工具包、其中的文件與範例，並遵守該版本的實際角色規格。缺少工具包、必要素材或無法判定規格時，先向我確認。',
    instructions, ...values,
    '保留原始圖片的畫質、解析度與透明資訊。保留原始素材，任何必要的衍生檔案須另存。',
    '更新現有角色時一律保留原角色 ID，並保留未指定修改的資料。',
    '依本次製作類型交付可匯入的角色 ZIP。輸出前依工具包驗證必要檔案、封裝結構、資料欄位及素材引用。可執行 Python 時，請依工具包說明實際執行 validate_character.py 與打包工具，交付 JSON 驗證報告並摘要仍需確認的項目。'
  ].join('\n\n');
}
