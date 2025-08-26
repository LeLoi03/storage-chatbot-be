import 'reflect-metadata';
import { container } from 'tsyringe';

// --- Core Application Services and Configurations ---
import { ConfigService } from './config/config.service';
import { StorageConversationService } from './chatbot/services/storageConversation.service';

/**
 * Configure the Tsyringe IoC container by registering all application services.
 */

container.registerSingleton(ConfigService);
container.registerSingleton(StorageConversationService);

export default container;