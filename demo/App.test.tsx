import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it} from 'vitest';

import App from '~/App';
import {setTheme} from '~/chrome/theme';
import {i18n} from '~/i18n';

afterEach(() => {
  setTheme('system');
  void i18n.changeLanguage('ko');
});

describe('App', () => {
  it('shows the drop hint when no file is open', () => {
    render(<App />);
    expect(screen.getByRole('heading', {name: '파일 뷰어'})).toBeInTheDocument();
    expect(screen.getByText(/끌어다 놓으면/)).toBeInTheDocument();
  });

  it('links the CVP logo and the repository', () => {
    render(<App />);
    expect(screen.getByRole('link', {name: 'CVP 홈페이지'})).toHaveAttribute(
      'href',
      'https://www.cvp.run'
    );
    expect(screen.getByRole('link', {name: 'GitHub 저장소'})).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/github\.com\/cvprun\//)
    );
  });

  it('switches the language and the theme from the icon menus', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('combobox', {name: '테마'}));
    await user.click(screen.getByRole('option', {name: '어둡게'}));
    expect(document.documentElement).toHaveClass('dark');

    await user.click(screen.getByRole('combobox', {name: '언어'}));
    await user.click(screen.getByRole('option', {name: 'English'}));
    expect(await screen.findByRole('combobox', {name: 'Language'})).toBeInTheDocument();
  });
});
