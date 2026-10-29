export const errorHandler = (err, req, res, next) => {
  console.error('[Error Details]:', err.stack || err.message);

  if (err.type === 'entity.too.large' || err.statusCode === 413 || err.status === 413) {
    return res.status(413).json({
      success: false,
      message: 'הקובץ שנשלח גדול מדי (מעל מגבלת השרת). אנא בחר תמונה קטנה מ-5MB.'
    });
  }

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};
