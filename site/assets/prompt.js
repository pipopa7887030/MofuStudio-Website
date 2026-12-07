export const MODES = {
  full: ['完整角色製作', '依工具包和我提供的素材，完成一位角色的設定、立繪分類、台詞及可匯入角色 ZIP。'],
  assets: ['單純素材整理', '只整理素材、檔名、資料夾與清單。保留既有角色設定與台詞。交付整理結果，只有我要求封裝時才製作角色 ZIP。'],
  dialogue: ['專屬台詞製作', '只處理台詞；保留圖片、角色 ID、性格、說話風格及其他設定。交付 dialogues.json 與台詞驗證報告。'],
  update: ['現有角色更新', '讀取現有角色 ZIP 或資料夾及我指定的更新範圍，保留原角色 ID、性格、說話風格、素材及未指定變更的台詞。交付更新差異及同 ID 更新包。']
};

export const DIALOGUE_MODES = {
  full: ['完整台詞製作', '使用事件表逐一安排 Desktop、AiCommon、MahjongCoach 共 89 項事件。依觸發情境、表情與角色聲線寫自然、各有功能的可播放短句。先確認原有台詞需要保留的範圍。'],
  fill: ['缺少及不足台詞補齊', '先向我取得角色目前生效的台詞快照和本次要補齊的事件或建議句數。若只有舊角色 ZIP，請先確認它是否等同目前生效版本。保留原句原字、順序、立繪與明確靜音；只在確認的缺項追加新句。用 merge_dialogues.py 先預覽差異，交付僅含變更事件的 dialogues.json；每個變更事件須帶齊原有效台詞及追加句。'],
  targeted: ['指定事件台詞修改', '先確認分類、精確事件鍵、修改內容及要追加或替換。只輸出指定事件，省略未指定事件與欄位。提交同一事件的 Lines 會取代該事件目前的有效台詞清單；追加時須帶齊原有效台詞與新句。']
};

export function makePrompt(mode, fields = {}, dialogueMode = 'full') {
  const selected = Object.hasOwn(MODES, mode) ? mode : 'full';
  const selectedDialogue = Object.hasOwn(DIALOGUE_MODES, dialogueMode) ? dialogueMode : 'full';
  const [title, instructions] = MODES[selected];
  const dialogue = selected === 'dialogue' ? DIALOGUE_MODES[selectedDialogue] : null;
  const preserve = selected === 'update' || selected === 'assets' || dialogue && selectedDialogue !== 'full';
  const entries = [
    ['角色名稱', fields.name], ['角色種族', fields.species],
    ['角色性格', fields.personality], ['說話風格', fields.voice]
  ];
  const values = entries.map(([label, value]) => {
    const fallback = preserve ? '沿用我提供的既有資料。需要時再向我確認' : '僅在本次製作範圍內依規格協助設計';
    return `- ${label}：${value?.trim() || fallback}`;
  });
  return [
    `請協助製作一位 MofuLink 角色｜${title}${dialogue ? '｜' + dialogue[0] : ''}`,
    '視為全新對話。MofuLink 是 Windows 桌寵，含日麻 AI 教練。先解壓並閱讀 Character Studio 的 GPT_INSTRUCTIONS.md、ROLE_SPEC.md、DIALOGUE_WRITING.md、EVENT_REFERENCE.json 和 Example，從工具包取得全部格式、事件、觸發、預設表情、寫作原則與驗證方法。只使用這些資料及我提供的角色素材；沒有足夠資料就先向我確認。',
    instructions, dialogue?.[1], ...values,
    '維持一位角色的稱呼、句長、節奏及情緒界線，依各事件的情境換內容，避免跨事件套同一句。只用事件表允許且情境可能提供的變數。保留明確靜音，不自行設定最低句數。',
    '保留原始圖片的畫質、尺寸與透明資訊。既有角色一律保留原角色 ID，並保留未指定修改的資料。這次只處理一個角色。',
    dialogue
      ? '輸出前依工具包驗證。可以執行 Python 時，用 validate_character.py 單獨驗證 dialogues.json，附上台詞報告。有角色來源時可檢查立繪引用。只有我另要求封裝且提供必要素材時，才製作角色 ZIP。'
      : '輸出前依工具包驗證必要檔案、欄位與素材引用。如範圍包含角色 ZIP，使用 pack_character.py 打包並讀回 ZIP，附上 JSON 驗證報告。',
    '若無法讀檔或執行工具，說明哪些內容只完成草稿，哪些驗證仍待執行。'
  ].filter(Boolean).join('\n\n');
}
