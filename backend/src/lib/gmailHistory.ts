export interface GmailHistoryMessage {
  externalId: string;
  sender: string;
  subject: string | null;
  snippet: string;
}

export interface FetchGmailHistoryInput {
  accessToken: string;
  startHistoryId: string;
}

interface GmailHistoryListResponse {
  history?: Array<{
    messagesAdded?: Array<{
      message?: { id?: string };
    }>;
  }>;
}

interface GmailMessageResponse {
  id?: string;
  snippet?: string;
  payload?: {
    headers?: Array<{ name?: string; value?: string }>;
  };
}

function headerValue(
  headers: Array<{ name?: string; value?: string }> | undefined,
  name: string,
): string | undefined {
  const match = headers?.find((header) => header.name?.toLowerCase() === name.toLowerCase());
  return match?.value?.trim() || undefined;
}

async function gmailGet<T>(accessToken: string, url: string): Promise<T | null> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    return null;
  }
  return (await response.json()) as T;
}

export async function fetchGmailHistoryMessages(
  input: FetchGmailHistoryInput,
): Promise<GmailHistoryMessage[]> {
  const historyUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/history');
  historyUrl.searchParams.set('startHistoryId', input.startHistoryId);
  historyUrl.searchParams.set('historyTypes', 'messageAdded');

  const history = await gmailGet<GmailHistoryListResponse>(input.accessToken, historyUrl.toString());
  if (history === null) {
    return [];
  }

  const messageIds = new Set<string>();
  for (const entry of history.history ?? []) {
    for (const added of entry.messagesAdded ?? []) {
      const id = added.message?.id?.trim();
      if (id) {
        messageIds.add(id);
      }
    }
  }

  const messages: GmailHistoryMessage[] = [];
  for (const messageId of messageIds) {
    const messageUrl = new URL(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}`,
    );
    messageUrl.searchParams.set('format', 'metadata');
    messageUrl.searchParams.append('metadataHeaders', 'From');
    messageUrl.searchParams.append('metadataHeaders', 'Subject');

    const message = await gmailGet<GmailMessageResponse>(input.accessToken, messageUrl.toString());
    if (message === null) {
      continue;
    }

    const sender = headerValue(message.payload?.headers, 'From') ?? 'unknown';
    const subject = headerValue(message.payload?.headers, 'Subject') ?? null;
    const snippet = (message.snippet ?? '').slice(0, 280);
    messages.push({
      externalId: message.id ?? messageId,
      sender,
      subject,
      snippet,
    });
  }

  return messages;
}
