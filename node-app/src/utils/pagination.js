/**
 * Pagination Utilities
 * Efficient pagination for large datasets (1000+ products)
 * Supports both offset-based and cursor-based pagination
 */

/**
 * Parse pagination parameters from request
 * @param {Object} query - Request query parameters
 * @returns {Object} Parsed pagination options
 */
const parsePaginationParams = (query) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20)); // Max 100 per page
  const skip = (page - 1) * limit;

  return { page, limit, skip };
};

/**
 * Create pagination metadata
 * @param {number} total - Total count of items
 * @param {number} page - Current page
 * @param {number} limit - Items per page
 * @returns {Object} Pagination metadata
 */
const createPaginationMeta = (total, page, limit) => {
  const totalPages = Math.ceil(total / limit);
  const hasNextPage = page < totalPages;
  const hasPrevPage = page > 1;

  return {
    currentPage: page,
    totalPages,
    totalItems: total,
    itemsPerPage: limit,
    hasNextPage,
    hasPrevPage,
    nextPage: hasNextPage ? page + 1 : null,
    prevPage: hasPrevPage ? page - 1 : null,
  };
};

/**
 * Cursor-based pagination helper
 * More efficient for large datasets than offset-based
 * @param {Object} query - Mongoose query object
 * @param {Object} options - Pagination options
 * @returns {Promise<Object>} Paginated results with cursor
 */
const cursorPaginate = async (query, options = {}) => {
  const {
    limit = 20,
    cursor = null, // Last item's _id from previous page
    sortField = "createdAt",
    sortOrder = -1,
  } = options;

  // Build cursor query
  const cursorQuery = { ...query };
  if (cursor) {
    if (sortOrder === -1) {
      // Descending: get items before cursor
      cursorQuery[sortField] = { $lt: cursor };
    } else {
      // Ascending: get items after cursor
      cursorQuery[sortField] = { $gt: cursor };
    }
  }

  // Fetch limit + 1 to check if there's a next page
  const results = await query
    .find(cursorQuery)
    .sort({ [sortField]: sortOrder })
    .limit(limit + 1)
    .lean();

  const hasNextPage = results.length > limit;
  const items = hasNextPage ? results.slice(0, limit) : results;
  const nextCursor = hasNextPage ? items[items.length - 1][sortField] : null;

  return {
    items,
    hasNextPage,
    nextCursor,
    count: items.length,
  };
};

/**
 * Offset-based pagination helper
 * Traditional pagination with page numbers
 * @param {Object} Model - Mongoose model
 * @param {Object} filter - Query filter
 * @param {Object} options - Pagination options
 * @returns {Promise<Object>} Paginated results
 */
const offsetPaginate = async (Model, filter, options = {}) => {
  const {
    page = 1,
    limit = 20,
    sort = { createdAt: -1 },
    select = null,
    populate = null,
  } = options;

  const skip = (page - 1) * limit;

  // Execute query and count in parallel
  const [items, total] = await Promise.all([
    Model.find(filter)
      .select(select)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate(populate)
      .lean(),
    Model.countDocuments(filter),
  ]);

  const meta = createPaginationMeta(total, page, limit);

  return {
    items,
    meta,
  };
};

/**
 * Format paginated response
 * @param {Array} items - Data items
 * @param {Object} meta - Pagination metadata
 * @param {string} message - Response message
 * @returns {Object} Formatted response
 */
const formatPaginatedResponse = (items, meta, message = "success") => {
  return {
    message,
    data: items,
    pagination: meta,
  };
};

module.exports = {
  parsePaginationParams,
  createPaginationMeta,
  cursorPaginate,
  offsetPaginate,
  formatPaginatedResponse,
};
