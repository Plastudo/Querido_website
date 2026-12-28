import { Routes, Route, useParams } from 'react-router-dom';
import AdminDashboard from './AdminDashboard';
import QuestionnaireEditor from './QuestionnaireEditor';
import Publish from './Publish';
import { PreviewLayout, PreviewHome, PreviewQuestionnaire, PreviewBudget } from './Preview';

function EditorPage() {
  const { prefix } = useParams<{ prefix: string }>();
  return <QuestionnaireEditor key={prefix} />;
}

export default function AdminApp() {
  return (
    <Routes>
      <Route index element={<AdminDashboard />} />
      <Route path="editor/:prefix" element={<EditorPage />} />
      <Route path="publicar" element={<Publish />} />
      <Route path="preview" element={<PreviewLayout />}>
        <Route index element={<PreviewHome />} />
        <Route path="orcamento" element={<PreviewBudget />} />
        <Route path=":prefix" element={<PreviewQuestionnaire />} />
      </Route>
    </Routes>
  );
}
