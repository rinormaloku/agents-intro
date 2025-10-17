import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import { Database, Conversation, Message } from './types';

// Database setup
const dbFile = './db.json';
const adapter = new JSONFile<Database>(dbFile);
const defaultData: Database = { conversations: [], currentConversationId: null };
export const db = new Low<Database>(adapter, defaultData);

// Database helper functions
export async function initDatabase() {
  await db.read();
  db.data ||= defaultData;
}

export async function createConversation(systemPrompt: string): Promise<string> {
  await db.read();
  const conversationId = Date.now().toString();
  const conversation: Conversation = {
    id: conversationId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [{ role: 'system', content: systemPrompt }],
  };
  db.data!.conversations.push(conversation);
  db.data!.currentConversationId = conversationId;
  await db.write();
  return conversationId;
}

export async function getCurrentConversation(): Promise<Conversation | null> {
  await db.read();
  const currentId = db.data!.currentConversationId;
  if (!currentId) return null;
  return db.data!.conversations.find(c => c.id === currentId) || null;
}

export async function addMessage(conversationId: string, message: Message) {
  await db.read();
  const conversation = db.data!.conversations.find(c => c.id === conversationId);
  if (conversation) {
    conversation.messages.push(message);
    conversation.updatedAt = new Date().toISOString();
    await db.write();
  }
}

export async function listConversations(): Promise<Conversation[]> {
  await db.read();
  return db.data!.conversations || [];
}

export async function switchConversation(conversationId: string): Promise<boolean> {
  await db.read();
  const conversation = db.data!.conversations.find(c => c.id === conversationId);
  if (conversation) {
    db.data!.currentConversationId = conversationId;
    await db.write();
    return true;
  }
  return false;
}

// Conversation UI helpers
export async function continueConversationChoice(
  getUserInput: (prompt: string) => Promise<string>,
  systemPrompt: string
): Promise<string> {
  let conversation = await getCurrentConversation();

  if (!conversation) {
    const conversationId = await createConversation(systemPrompt);
    console.log('Started new conversation.');
    return conversationId;
  }

  console.log(`\nContinuing conversation from ${new Date(conversation.createdAt).toLocaleString()}`);
  console.log(`Messages in history: ${conversation.messages.length}`);
  const continueChoice = await getUserInput('Continue this conversation? (y/n/list): ');

  if (continueChoice.toLowerCase() === 'list') {
    const conversations = await listConversations();
    console.log('\nAvailable conversations:');
    conversations.forEach((conv, idx) => {
      console.log(`${idx + 1}. ID: ${conv.id} - Created: ${new Date(conv.createdAt).toLocaleString()} - Messages: ${conv.messages.length}`);
    });
    const choice = await getUserInput('\nEnter conversation number to switch (or 0 for new): ');
    const choiceNum = parseInt(choice);
    if (choiceNum > 0 && choiceNum <= conversations.length) {
      const selectedConv = conversations[choiceNum - 1];
      if (selectedConv) {
        await switchConversation(selectedConv.id);
        return selectedConv.id;
      }
    }
    const conversationId = await createConversation(systemPrompt);
    console.log('Started new conversation.');
    return conversationId;
  } else if (continueChoice.toLowerCase() === 'n') {
    const conversationId = await createConversation(systemPrompt);
    console.log('Started new conversation.');
    return conversationId;
  }

  return conversation.id;
}
