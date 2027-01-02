import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LibraryChecklist } from './LibraryChecklist';

const MOUSE = { detail: 1 };
const options = ['a', 'b', 'c'].map(path => ({ path, name: path.toUpperCase(), note: '', isDisabled: path === 'c' }));

const pick = (selected: string[], act: (option: HTMLElement) => void) => {
    const onChange = vi.fn();
    render(<LibraryChecklist label="Add to" options={options} selected={selected} onChange={onChange} />);
    act(screen.getByRole('checkbox', { name: 'B' }));
    return onChange.mock.calls[0][0];
};

it('picks only the clicked library', () => expect(pick(['a'], option => fireEvent.click(option, MOUSE))).toEqual(['b']));
it('adds one with Ctrl', () => expect(pick(['a'], option => fireEvent.click(option, { ...MOUSE, ctrlKey: true }))).toEqual(['a', 'b']));
it('adds one with its checkbox', () => expect(pick(['a'], option => fireEvent.click(option.querySelector('[data-tick]')!, MOUSE))).toEqual(['a', 'b']));
it('removes one with the keyboard', () => expect(pick(['a', 'b'], option => fireEvent.click(option))).toEqual(['a']));
it('leaves out what cannot be picked when all are wanted', () => expect(pick([], () => fireEvent.click(screen.getByRole('button', { name: 'All' })))).toEqual(['a', 'b']));
