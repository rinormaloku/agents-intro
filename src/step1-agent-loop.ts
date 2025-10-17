/*

1. Define a list of tools that has arguments.
2. Receive user query from input
3. Send the user query, a system prompt, and the list of tools to OpenAI's LLM
4. Receive from OpenAI a response that includes the tool to use and its arguments
5. Call the tool with the arguments
6. Add the tool response to the conversation
7. Repeat until there are no more tool calls
8. Receive from OpenAI a final response to the user query
9. Send the final response to the user
*/

import OpenAI from 'openai';
import { Message } from './utils/types';
import { getBuiltInTools, executeBuiltInTool } from './utils/tools';
import { getIOConfig, createReadlineInterface, getUserInput } from './utils/io';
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

  const userQuery = interactive
    ? await getUserInput(rl, 'User: ', interactive)
    : cliInput!;

  if (rl) rl.close();

  console.log('\nProcessing your request...\n');

  const messages: Message[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userQuery },
  ];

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

    if (responseMessage.tool_calls && responseMessage.tool_calls.length > 0) {
      console.log(`Assistant is using tools: ${responseMessage.tool_calls.map(tc => tc.type === 'function' ? tc.function.name : 'unknown').join(', ')}\n`);

      for (const toolCall of responseMessage.tool_calls) {
        if (toolCall.type !== 'function') continue;

        const toolName = toolCall.function.name;
        const toolArgs = JSON.parse(toolCall.function.arguments);

        console.log(`Calling ${toolName} with args:`, toolArgs);

        const toolOutput = executeBuiltInTool(toolName, toolArgs);
        console.log(`Tool output:`, toolOutput, '\n');

        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: toolOutput,
        });
        // Context after tool call: [../images/img1-context.png]
      }

      continueLoop = true;
    } else {
      // Context at the final response: [../images/img2-response.png]
      continueLoop = false;

      console.log('Assistant:', responseMessage.content);
    }
  }
}

runAgenticLoop().catch(console.error);
