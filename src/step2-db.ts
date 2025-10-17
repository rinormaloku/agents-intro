/*
  Keep the messages in a database (lowdb) so that I can continue conversations
*/

import OpenAI from 'openai';
import { Message } from './utils/types';
import { getBuiltInTools, executeBuiltInTool } from './utils/tools';
import { getIOConfig, createReadlineInterface, getUserInput } from './utils/io';
import { continueConversationChoice, getCurrentConversation, addMessage } from './utils/db';
import dotenv from 'dotenv';
dotenv.config({ path: './.env' });

async function runAgenticLoop() {
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const systemPrompt = 'You are a helpful assistant with access to tools. Use the tools when needed to answer user questions.';

  const tools = getBuiltInTools();

  const { cliInput, interactive } = getIOConfig();
  const rl = createReadlineInterface(interactive);

  const conversationId = await continueConversationChoice(
    (prompt: string) => getUserInput(rl, prompt, interactive),
    systemPrompt
  );

  const userQuery = interactive
    ? await getUserInput(rl, 'User: ', interactive)
    : cliInput!;

  if (rl) rl.close();

  console.log('\nProcessing your request...\n');

  const userMessage: Message = { role: 'user', content: userQuery };
  await addMessage(conversationId, userMessage);

  const conversation = await getCurrentConversation();
  const messages: Message[] = [...conversation!.messages];

  let continueLoop = true;

  while (continueLoop) {
    const response = await openai.chat.completions.create({
      model: 'gpt-4.1-mini',
      messages: messages,
      tools: tools,
      tool_choice: 'auto',
    });

    const responseMessage = response.choices[0]?.message;
    if (!responseMessage) {
      console.error('No response from OpenAI');
      break;
    }

    messages.push(responseMessage);
    await addMessage(conversationId, responseMessage);

    if (responseMessage.tool_calls && responseMessage.tool_calls.length > 0) {
      console.log(`Assistant is using tools: ${responseMessage.tool_calls.map(tc => tc.type === 'function' ? tc.function.name : 'unknown').join(', ')}\n`);


      for (const toolCall of responseMessage.tool_calls) {
        if (toolCall.type !== 'function') continue;

        const toolName = toolCall.function.name;
        const toolArgs = JSON.parse(toolCall.function.arguments);

        console.log(`Calling ${toolName} with args:`, toolArgs);

        const toolOutput = executeBuiltInTool(toolName, toolArgs);
        console.log(`Tool output:`, toolOutput, '\n');

        const toolMessage: Message = {
          role: 'tool',
          tool_call_id: toolCall.id,
          content: toolOutput,
        };
        messages.push(toolMessage);

        await addMessage(conversationId, toolMessage);
      }

      continueLoop = true;
    } else {
      continueLoop = false;
      console.log('Assistant:', responseMessage.content);
    }
  }
}

runAgenticLoop().catch(console.error);
