import {useTranslation} from 'react-i18next';

/** 데모 앱. 파일을 놓으면 브라우저 안에서 라벨링한다(docs/guides/demo-app.md). */
export default function App() {
  const {t} = useTranslation();
  return (
    <main className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
      <h1 className="text-2xl font-semibold">{t('app.title')}</h1>
      <p className="text-muted-foreground">{t('empty.hint')}</p>
    </main>
  );
}
