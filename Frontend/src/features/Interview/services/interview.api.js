import { api } from "../../../services/api";

/**
 * @description service to generate interview report based on user self declaration, resume and job description
 */
export const generateInterviewReport = async ({ jobDescription, selfDescription, resumeFile }) => {
    const formData = new FormData();
    formData.append("jobDescription", jobDescription);
    formData.append("selfDescription", selfDescription);
    if (resumeFile) {
        formData.append("resume", resumeFile);
    }

    const response = await api.post("/api/interview/", formData);
    return response.data;
};

/** 
 * @description service to get interview report by interviewid
 */
export const getInterviewReportByID = async (interviewId) => {
    const response = await api.get(`/api/interview/report/${interviewId}`);
    return response.data;
};

/**
 * @description service to get all interview reports of logged in user
 */
export const getAllInterviewReports = async () => {
    const response = await api.get("/api/interview/");
    return response.data;
};

/**
 * @description service to get available industry-standard resume templates
 */
export const getResumeTemplates = async () => {
    const response = await api.get("/api/interview/resume/templates");
    return response.data;
};

/**
 * @description service to download generated strictly 1-page resume PDF for an interview report
 */
export const getResumePdf = async (interviewReportId, template = "harvard") => {
    try {
        const response = await api.get(`/api/interview/resume/pdf/${interviewReportId}?template=${encodeURIComponent(template)}`, {
            responseType: "blob"
        });
        return response.data;
    } catch (err) {
        if (err?.response?.data instanceof Blob) {
            try {
                const text = await err.response.data.text();
                const parsed = JSON.parse(text);
                if (parsed?.message) {
                    throw new Error(parsed.message, { cause: err });
                }
            } catch (parseErr) {
                if (parseErr instanceof Error && !(parseErr instanceof SyntaxError)) {
                    throw parseErr;
                }
            }
        }
        throw err;
    }
};

/**
 * @description service to fetch resume HTML preview
 */
export const getResumePreview = async (interviewReportId, template = "harvard") => {
    const response = await api.get(`/api/interview/resume/preview/${interviewReportId}?template=${encodeURIComponent(template)}`);
    return response.data;
};
