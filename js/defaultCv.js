/**
 * The sample CV loaded on first visit (and via File → Reset to default CV).
 * Jane Doe is fictional: her employers, papers, awards and contact details are
 * made up (an example.com address and a US 555-01xx phone number, a range
 * reserved for fiction). The universities are real but she never attended them.
 * Plain data in the same format as a backup copy; ids are assigned by normalizeCv().
 */
export const DEFAULT_CV = {
  personal: {
    name: 'Jane Doe',
    headline: 'Senior Machine Learning Engineer',
    email: 'jane.doe@example.com',
    phone: '+1 206 555 0142',
    location: 'Seattle, WA',
    country: 'United States',
    linkedin: 'linkedin.com/in/janedoe',
    website: 'github.com/janedoe',
  },
  sections: [
    {
      title: 'Profile',
      kind: 'text',
      content: 'Nigerian-born machine learning engineer with a PhD from Carnegie Mellon and eight years of research and industry experience. I build reliable ML systems for healthcare, with a focus on models that work well for under-represented patient groups, and I love mentoring the next generation of African engineers.',
    },
    {
      title: 'Work Experience',
      type: 'experience',
      entries: [
        {
          title: 'Senior Machine Learning Engineer',
          subtitle: 'Lumora Health, Seattle, WA',
          start: '2022-07',
          end: 'present',
          bullets: [
            'Lead a team of six engineers building diagnostic models used in **40+ hospitals** across North America.',
            'Shipped a chest X-ray triage model that cut average radiologist review time by **32%**.',
            'Designed a fairness evaluation pipeline that is now required before every model release.',
            'Reduced model serving costs by $1.2M a year by moving inference to optimised GPU batching.',
          ],
        },
        {
          title: 'Research Intern',
          subtitle: 'Atlas AI Research, New York, NY',
          start: '2020-05',
          end: '2020-08',
          bullets: [
            'Developed a semi-supervised method for medical image segmentation that needed 70% fewer labels; published at MICCAI.',
          ],
        },
      ],
    },
    {
      title: 'Education',
      type: 'education',
      entries: [
        {
          title: 'PhD in Machine Learning',
          subtitle: 'Carnegie Mellon University, Pittsburgh, PA',
          start: '2017-08',
          end: '2022-05',
          bullets: [
            'Thesis: *Learning from Few Labels in Medical Imaging*.',
            'Teaching assistant for Introduction to Machine Learning (300+ students) for three semesters.',
          ],
        },
        {
          title: 'MSc in Computer Science',
          subtitle: 'University of Toronto, Toronto, ON',
          start: '2015-09',
          end: '2017-06',
          bullets: [
            'GPA 3.95/4.0. Research on uncertainty estimation for deep neural networks.',
          ],
        },
        {
          title: 'BSc (Hons) Computer Science, First Class',
          subtitle: 'University of Lagos, Lagos, Nigeria',
          start: '2010-09',
          end: '2014-07',
          bullets: [
            'Graduated top of a class of 180 (CGPA 4.82/5.00).',
            'Final year project: a Yoruba-to-English text translation tool for market traders.',
          ],
        },
      ],
    },
    {
      title: 'Publications',
      type: 'publications',
      entries: [
        {
          title: 'Fewer Labels, Fairer Models: Semi-Supervised Learning for Chest X-Rays',
          subtitle: 'J. Doe, A. Okafor, M. Chen. Conference on Medical Image Computing (MICCAI)',
          start: '2021-09',
        },
        {
          title: 'Calibrated Uncertainty for Clinical Deep Learning',
          subtitle: 'J. Doe, R. Patel. Workshop on Machine Learning for Health',
          start: '2019-12',
        },
      ],
    },
    {
      title: 'Skills',
      type: 'skills',
      entries: [
        { title: 'Machine learning', subtitle: 'PyTorch, JAX, scikit-learn, computer vision, model evaluation' },
        { title: 'Engineering', subtitle: 'Python, C++, SQL, Docker, Kubernetes, AWS' },
        { title: 'Leadership', subtitle: 'Team management, technical mentoring, research planning' },
      ],
    },
    {
      title: 'Languages',
      type: 'languages',
      entries: [
        { title: 'English', subtitle: 'Fluent' },
        { title: 'Yoruba', subtitle: 'Native' },
        { title: 'French', subtitle: 'Intermediate (B1)' },
      ],
    },
    {
      title: 'Awards and Honours',
      type: 'awards',
      entries: [
        { title: 'Graduate Fellowship in Artificial Intelligence', subtitle: 'Carnegie Mellon University', start: '2018-09' },
        { title: 'International Graduate Scholarship', subtitle: 'University of Toronto', start: '2015-09' },
        { title: 'Best Graduating Student, Faculty of Science', subtitle: 'University of Lagos', start: '2014-07' },
      ],
    },
    {
      title: 'Volunteering',
      type: 'activities',
      entries: [
        {
          title: 'Founder and Lead Mentor',
          subtitle: 'CodeHer Lagos (online mentoring programme)',
          start: '2019-01',
          end: 'present',
          bullets: [
            'Started a free programme that has mentored 250+ Nigerian women into tech careers and graduate school.',
            'Run monthly online sessions on CVs, scholarship applications and interview practice.',
          ],
        },
        {
          title: 'Volunteer Tutor',
          subtitle: 'Seattle Public Library, Seattle, WA',
          start: '2023-02',
          end: 'present',
          bullets: ['Teach free weekend Python classes for teenagers.'],
        },
      ],
    },
  ],
  style: {
    layout: 'two-column',
    font: 'Lato',
    fontSize: 10,
    lineHeight: 1.3,
    margin: 14,
    accent: '#1e3a5f',
  },
};
