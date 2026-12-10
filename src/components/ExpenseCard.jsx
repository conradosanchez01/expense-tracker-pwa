import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatAmount } from '../data/categories';
import { getReceiptThumbnail } from '../services/cloudinary';
import CategoryBadge from './CategoryBadge';
import '../styles/expenses.css';


export default function ExpenseCard({ expense }) {
  const [failedUrl, setFailedUrl] = useState(null);
  if (!expense) return null;
  const thumb = getReceiptThumbnail(expense.receiptUrl, 200);

  return (
    <article className="expense-card">
      <Link to={`/expenses/${expense.id}`} className="expense-card__link">
        {thumb && (failedUrl === thumb ? (
          <span className="expense-card__thumb" role="img" aria-label="Tiene comprobante">📎</span>
        ) : (
          <img className="expense-card__thumb" src={thumb} alt="Comprobante" loading="lazy"
            onError={() => setFailedUrl(thumb)} />
        ))}
        <div className="expense-card__info">
          <span className="expense-card__description">
            {expense.title || expense.description || 'Gasto'}
          </span>
          <CategoryBadge category={expense.category} />
        </div>
        <strong className="expense-card__amount">
          {formatAmount(expense.amount)}
        </strong>
      </Link>
    </article>
  );
}
