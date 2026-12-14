'use client';

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Send } from 'lucide-react';
import { Button, Textarea } from '@/components/ui';

interface Props {
  onSend: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

export function AssistantComposer({ onSend, disabled, placeholder }: Props) {
  const [value, setValue] = useState('');

  function submit() {
    const text = value.trim();
    if (!text || disabled) return;
    onSend(text);
    setValue('');
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex items-end gap-2">
      <label htmlFor="resolveai-input" className="sr-only">
        Message ResolveAI
      </label>
      <Textarea
        id="resolveai-input"
        rows={2}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        maxLength={1000}
        disabled={disabled}
        placeholder={placeholder ?? 'Ask about products, your order, a refund or a complaint…'}
        className="min-h-[46px] resize-none"
      />
      <Button type="submit" variant="dark" disabled={disabled || !value.trim()} aria-label="Send message">
        <Send className="h-4 w-4" />
      </Button>
    </form>
  );
}
