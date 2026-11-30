const Post = require("../Models/Post");
const User = require("../Models/UserSchema");
const cloudinary = require("../Config/cloudinary");
const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError");

function uploadToCloudinary(file) {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                resource_type: "image",
            },
            (error, result) => {
                if (error) {
                    return reject(error);
                }

                resolve(result);
            }
        );

        uploadStream.end(file.buffer);
    });
}

async function createPostService(
    authorId,
    postId,
    text,
    type,
    tags,
    code,
    codeLanguage,
    existingImages,
    files = []
) {
    let parsedTags = [];

    if (tags) {
        try {
            parsedTags = typeof tags === "string" ? JSON.parse(tags) : tags;
        } catch (err) {
            parsedTags = [];
        }
    }

    if (postId) {
        const post = await Post.findOne({
            _id: postId,
            author: authorId,
        });

        if (!post) {
            throw new ApiError(404, "Post not found or unauthorized.");
        }

        let parsedExistingImages = [];

        try {
            parsedExistingImages = JSON.parse(existingImages || "[]");
        } catch {
            throw new ApiError(400, "Invalid existing images data.");
        }

        if (!Array.isArray(parsedExistingImages)) {
            throw new ApiError(400, "Existing images must be an array.");
        }

        const oldImages = post.images || [];

        const oldImageIds = new Set(
            oldImages.map((image) => image._id.toString())
        );

        const requestedImageIds = parsedExistingImages.map(
            (image) => image._id
        );

        if (
            requestedImageIds.some(
                (id) => typeof id !== "string" || !oldImageIds.has(id)
            ) ||
            new Set(requestedImageIds).size !== requestedImageIds.length
        ) {
            throw new ApiError(400, "Invalid existing image.");
        }

        const imagesToKeep = oldImages.filter((image) =>
            requestedImageIds.includes(image._id.toString())
        );

        const newImages = [];

        for (const file of files || []) {
            const uploaded = await uploadToCloudinary(file);

            newImages.push({
                url: uploaded.secure_url,
                publicId: uploaded.public_id,
                filename: file.originalname,
            });
        }

        const finalImages = [...imagesToKeep, ...newImages];

        if (finalImages.length > 5) {
            throw new ApiError(400, "Maximum 5 images allowed.");
        }

        const finalText = (text || "").trim();
        const finalCode = (code || "").trim();

        if (!finalText && !finalCode && finalImages.length === 0) {
            throw new ApiError(
                400,
                "Post must contain text, code, or an image."
            );
        }

        post.text = finalText;
        post.type = type || "Discussion";
        post.tags = parsedTags;
        post.code = code || "";
        post.codeLanguage = code ? codeLanguage || "javascript" : "";
        post.images = finalImages;

        await post.save();

        const retainedPublicIds = new Set(
            imagesToKeep.map((image) => image.publicId)
        );

        const removedImages = oldImages.filter(
            (image) => !retainedPublicIds.has(image.publicId)
        );

        await Promise.allSettled(
            removedImages
                .filter((image) => image.publicId)
                .map((image) =>
                    cloudinary.uploader.destroy(image.publicId)
                )
        );

        return post;
    }

    const uploadedImages = [];

    if (files && files.length > 0) {
        for (const file of files) {
            const cloudinaryResult = await uploadToCloudinary(file);

            uploadedImages.push({
                url: cloudinaryResult.secure_url,
                publicId: cloudinaryResult.public_id,
                filename: file.originalname,
            });
        }
    }

    const createdPost = await Post.create({
        author: authorId,
        text: text || "",
        type: type || "Discussion",
        tags: parsedTags,
        code: code || "",
        codeLanguage: codeLanguage || "",
        images: uploadedImages,
    });

    const postAuthor = await User.findById(createdPost.author)
        .select("firstName lastName role profileImage");

    const newPost = {
        authorDetails: postAuthor,
        ...createdPost._doc,
    };

    return newPost;
}

async function getPostService(currentUser, type, topic, limit, skip, sortStage) {

    const transformationStages = [

        {
            $lookup: {
                from: "users",
                localField: "author",
                foreignField: "_id",
                as: "authorDetails"
            }
        },

        {
            $lookup: {
                from: "postcomments",
                let: { postId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$postId", "$$postId"] },
                                    { $eq: ["$parentComment", null] }
                                ]
                            }
                        }
                    },
                    { $project: { _id: 1 } }
                ],
                as: "commentsData"
            }
        },

        {
            $lookup: {
                from: "follows",
                let: { authorId: "$author" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$followedUser", "$$authorId"] },
                                    { $eq: ["$follower", currentUser] }
                                ]
                            }
                        }
                    },
                    { $project: { _id: 1 } }
                ],
                as: "followData"
            }
        },

        { $unwind: "$authorDetails" },

        {
            $addFields: {
                likesCount: { $size: { $ifNull: ["$likes", []] } },
                isLiked: { $in: [currentUser, { $ifNull: ["$likes", []] }] },
                commentsCount: { $size: "$commentsData" },
                bookmarksCount: { $size: "$bookmark" },
                isBookmark: { $in: [currentUser, { $ifNull: ["$bookmark", []] }] },
                isFollowingAuthor: { $gt: [{ $size: "$followData" }, 0] }
            }
        }
    ];

    const paginationStages = [

        { $sort: sortStage },

        { $skip: skip },

        { $limit: limit },

        {
            $project: {
                "authorDetails._id": 1,
                "authorDetails.firstName": 1,
                "authorDetails.lastName": 1,
                "authorDetails.profileImage": 1,
                "authorDetails.role": 1,
                type: 1,
                text: 1,
                tags: 1,
                code: 1,
                codeLanguage: 1,
                images: 1,
                likesCount: 1,
                isLiked: 1,
                commentsCount: 1,
                sharesCount: 1,
                bookmarksCount: 1,
                isBookmark: 1,
                isFollowingAuthor: 1,
                createdAt: 1
            }
        }
    ];

    let pipeline = [];
    let matchConditions = {};

    if (type) {
        matchConditions.type = type
    }

    if (topic) {
        matchConditions["tags.tagValue"] = topic.trim().toLowerCase();
    }

    if (Object.keys(matchConditions).length > 0) {
        pipeline.push({ $match: matchConditions });
    }

    pipeline.push(...transformationStages);
    pipeline.push(...paginationStages);

    const posts = await Post.aggregate(pipeline);
    return posts
}

async function getSinglePostService(currentUser, postId) {

    const pipeline = [
        {
            $match: {
                _id: new mongoose.Types.ObjectId(postId),
            },
        },

        {
            $lookup: {
                from: "users",
                localField: "author",
                foreignField: "_id",
                as: "authorDetails",
            },
        },

        {
            $lookup: {
                from: "postcomments",
                let: { postId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$postId", "$$postId"] },
                                    { $eq: ["$parentComment", null] },
                                ],
                            },
                        },
                    },
                    { $project: { _id: 1 } },
                ],
                as: "commentsData",
            },
        },

        {
            $lookup: {
                from: "postbookmarks",
                let: { postId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $eq: ["$post", "$$postId"],
                            },
                        },
                    },
                    { $project: { user: 1 } },
                ],
                as: "bookmarksData",
            },
        },

        {
            $lookup: {
                from: "follows",
                let: { authorId: "$author" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    {
                                        $eq: [
                                            "$followedUser",
                                            "$$authorId",
                                        ],
                                    },
                                    {
                                        $eq: [
                                            "$follower",
                                            currentUser,
                                        ],
                                    },
                                ],
                            },
                        },
                    },
                    { $project: { _id: 1 } },
                ],
                as: "followData",
            },
        },

        { $unwind: "$authorDetails" },

        {
            $addFields: {
                likesCount: {
                    $size: { $ifNull: ["$likes", []] },
                },

                isLiked: {
                    $in: [
                        currentUser,
                        { $ifNull: ["$likes", []] },
                    ],
                },

                commentsCount: {
                    $size: "$commentsData",
                },

                savesCount: {
                    $size: "$bookmarksData",
                },

                isBookmark: {
                    $in: [
                        currentUser,
                        {
                            $map: {
                                input: "$bookmarksData",
                                as: "b",
                                in: "$$b.user",
                            },
                        },
                    ],
                },

                isFollowingAuthor: {
                    $gt: [
                        { $size: "$followData" },
                        0,
                    ],
                },
            },
        },

        {
            $project: {
                _id: 1,
                authorDetails: {
                    _id: 1,
                    firstName: 1,
                    lastName: 1,
                    profileImage: 1,
                    role: 1,
                },
                type: 1,
                text: 1,
                tags: 1,
                code: 1,
                codeLanguage: 1,
                images: 1,
                likesCount: 1,
                isLiked: 1,
                commentsCount: 1,
                sharesCount: 1,
                savesCount: 1,
                isBookmark: 1,
                isFollowingAuthor: 1,
                createdAt: 1,
            },
        },
    ];

    const posts = await Post.aggregate(pipeline);

    if (!posts.length) {
        throw new ApiError(404, "Post not found.");
    }

    return posts[0]

}

async function deletePostService(authorId, id) {

    const post = await Post.findOne({
        _id: id,
        author: authorId,
    });

    if (!post) {
        throw new ApiError(404, "Post not found or unauthorized.");
    }

    const images = post.images || [];
    if (images.length > 0) {
        await Promise.allSettled(
            images
                .filter((image) => image.publicId)
                .map((image) =>
                    cloudinary.uploader.destroy(image.publicId)
                )
        );
    }

    const deletePost = await post.deleteOne();

    return deletePost

}

module.exports = { createPostService, getPostService, getSinglePostService, deletePostService }