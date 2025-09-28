// ===================================================================
// 設定項目
// ===================================================================

/** 監視対象のウェブページのURL */
const TARGET_URL =
  "https://ger.mixb.net/sale/articles/search?utf8=%E2%9C%93&article_search_form%5Btext%5D=&article_search_form%5Bcategory_type_id%5D=&article_search_form%5Barea_id%5D=3007&button=";

/** Slackに通知するためのIncoming Webhook URL */
const SLACK_WEBHOOK_URL = "";

/** 最後に取得した投稿を保存するためのキー */
const SCRIPT_PROPERTY_KEY = "LAST_TOP_ITEM_TEXT";

// ===================================================================
// メイン処理
// ===================================================================

/**
 * MixBの新着投稿を監視し、更新があればSlackに通知するメイン関数
 * この関数をトリガーに設定します。
 */
function checkElementUpdate() {
  try {
    // 前回保存した「比較用キー」を取得
    const lastContentKey =
      PropertiesService.getScriptProperties().getProperty(
        SCRIPT_PROPERTY_KEY
      ) || "";

    // 現在の最新投稿のHTMLブロックを取得
    const html = _fetchHtml(TARGET_URL);
    const latestItemHtml = _extractFirstArticleItemHtml(html);

    if (!latestItemHtml) {
      Logger.log("監視対象の投稿が見つかりませんでした。");
      return;
    }

    // HTMLブロックから記事データをオブジェクトとして解析
    const articleData = _parseArticleData(latestItemHtml);

    // タイトルと価格から、今回の「比較用キー」を生成
    const currentContentKey = `${articleData.title}::${articleData.price}`;
    Logger.log("最新の投稿キー: " + currentContentKey);

    // 前回のキーと比較し、変更があれば通知を実行
    if (currentContentKey && lastContentKey !== currentContentKey) {
      // Slack通知用に、人間が見やすいテキストをフォーマット
      const notificationText = `${articleData.title} (${articleData.price}) [${articleData.details}]`;

      _notifySlack(notificationText);
      Logger.log("更新を検知し、通知しました。");

      // 今回のキーを保存
      PropertiesService.getScriptProperties().setProperty(
        SCRIPT_PROPERTY_KEY,
        currentContentKey
      );
    } else {
      Logger.log("更新はありませんでした。");
    }
  } catch (e) {
    Logger.log("エラーが発生しました: " + e.message);
  }
}

// ===================================================================
// ヘルパー関数 (メイン処理から呼び出される個別の機能)
// ===================================================================

/**
 * 指定されたURLからHTMLをテキストとして取得します。
 * @param {string} url - 取得したいページのURL
 * @returns {string} - ページのHTMLコンテンツ
 */
function _fetchHtml(url) {
  return UrlFetchApp.fetch(url).getContentText();
}

/**
 * HTML全体から、最初の「商品リストの項目」のHTMLブロックだけを抽出します。
 * @param {string} html - ページ全体のHTML
 * @returns {string|null} - 抽出したHTMLブロック。見つからない場合はnull。
 */
function _extractFirstArticleItemHtml(html) {
  const match = html.match(
    /<li class='p-articles-list-item'[^>]*>[\s\S]*?<\/li>/
  );
  return match ? match[0] : null;
}

/**
 * Slackに通知メッセージを送信します。
 * @param {string} articleText - 通知したい整形済みの投稿テキスト
 */
function _notifySlack(articleText) {
  const message = `MixBに新しい投稿がありました！\n\`\`\`\n${articleText}\n\`\`\`\nURL: ${TARGET_URL}`;

  const payload = {
    text: message,
  };
  const options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
  };

  UrlFetchApp.fetch(SLACK_WEBHOOK_URL, options);
}

/**
 * 1つの記事のHTMLブロックから情報を抽出し、データオブジェクトとして返します。
 * @param {string} itemHtml - 1つの記事に対応するHTMLブロック
 * @returns {{title: string, price: string, details: string}} - 記事のデータオブジェクト
 */
function _parseArticleData(itemHtml) {
  // 正規表現を使い、各パーツを抽出する
  const titleMatch = itemHtml.match(
    /<div class='title js-title'>([\s\S]*?)<\/div>/
  );
  const priceMatch = itemHtml.match(
    /<div class='label info'>([\s\S]*?)<\/div>/
  );
  const detailsMatch = itemHtml.match(
    /<div class='lower-content[^>]*>([\s\S]*?)<\/div>/
  );

  // 抽出したテキストを整形。見つからない場合は'?'を代入。余分な空白は削除。
  const title = titleMatch
    ? titleMatch[1].trim().replace(/\s+/g, " ")
    : "タイトル不明";
  const price = priceMatch ? priceMatch[1].trim() : "?";
  const details = detailsMatch
    ? detailsMatch[1]
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    : "詳細不明";

  return { title, price, details };
}
