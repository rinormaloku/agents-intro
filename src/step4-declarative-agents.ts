/*
  Move all configuration to agent.yaml
  - Define MCP servers and select the built-in tools to use in agent.yaml
  - Dynamically initialize MCP clients and tools based on config
*/

import OpenAI from 'openai';
import { Message } from './utils/types';
import { executeBuiltInTool } from './utils/tools';
import { getIOConfig, createReadlineInterface, getUserInput } from './utils/io';
import { initDatabase, continueConversationChoice, getCurrentConversation, addMessage } from './utils/db';
import { initializeMcpClients, executeMcpToolCall, getMcpTools, closeMcpClients } from './utils/mcp';
import { loadAgentConfig, getEnabledBuiltInTools, executeListMcpServers } from './utils/config';
import dotenv from 'dotenv';
dotenv.config({ path: './.env' });

async function runAgenticLoop() {
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  console.log('🚀 Declarative Agent Demo Starting...\n');

  const agentConfig = loadAgentConfig();

  await initDatabase();

  await initializeMcpClients(agentConfig.mcpServers || []);

  const { cliInput, interactive } = getIOConfig();
  const rl = createReadlineInterface(interactive);

  const conversationId = await continueConversationChoice(
    (prompt: string) => getUserInput(rl, prompt, interactive),
    agentConfig.systemPrompt
  );

  const builtInTools = getEnabledBuiltInTools(agentConfig);

  console.log('\nAvailable tools:');
  console.log('Built-in tools:', builtInTools.map(t => (t as any).function.name).join(', '));
  console.log('MCP tools:', getMcpTools().map(t => (t as any).function.name).join(', '));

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
    const allTools = [...builtInTools, ...getMcpTools()];

    const response = await openai.chat.completions.create({
      model: 'gpt-4.1-mini',
      messages: messages,
      tools: allTools,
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

        const builtInToolNames = builtInTools.map(t => (t as any).function.name);
        let toolOutput: string;

        if (toolName === 'list_mcp_servers') {
          toolOutput = executeListMcpServers();
        } else if (builtInToolNames.includes(toolName)) {
          toolOutput = executeBuiltInTool(toolName, toolArgs);
        } else {
          toolOutput = await executeMcpToolCall(toolName, toolArgs);
        }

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

  await closeMcpClients();
}

runAgenticLoop().catch(console.error);
