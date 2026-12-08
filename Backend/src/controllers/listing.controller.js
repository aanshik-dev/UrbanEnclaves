import * as listingService from "../services/listing.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const getAllListingProperties = async (_req, res, next) => {
  try {
    const data = await listingService.getAllListedProperties();
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const createListing = async (req, res, next) => {
  try {
    const data = await listingService.createListingToken(req.user, req.body);
    sendSuccess(res, data, 201);
  } catch (err) {
    next(err);
  }
};

export const updateListedProperties = async (req, res, next) => {
  try {
    const data = await listingService.updateListingPropertyById(
      req.user,
      Number(req.params.listingId),
      req.body,
    );
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const deleteListingProperties = async (req, res, next) => {
  try {
    await listingService.deleteListingPropertyById(req.user, Number(req.params.listingId));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};

export const getMyListings = async (req, res, next) => {
  try {
    const data = await listingService.getMyListings(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const acceptListing = async (req, res, next) => {
  try {
    const data = await listingService.acceptListing(req.user, Number(req.params.listingId));
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const leaveListing = async (req, res, next) => {
  try {
    const data = await listingService.leaveListing(req.user, Number(req.params.id));
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
