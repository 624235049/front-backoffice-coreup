import { createFileRoute } from '@tanstack/react-router';
import { AssistantPage } from '@/features/platform/pages/assistant-page';

export const Route = createFileRoute('/_app/platform/assistant')({ component: AssistantPage });
