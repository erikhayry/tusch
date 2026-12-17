Feature: The comic page

  @REQ-297-1
  Scenario Outline: The comic page shows the panel and character counts
    Given I made a comic with <panels> panels from the article "<article>"
    When I open its comic page
    Then it says "<meta>" under the title, before the first card

    Examples:
      | panels | article                                               | meta                    |
      | 3      | https://example.com/article                           | 3 panels · 3 characters |
      | 1      | https://example.com/article/mock-error:one-character  | 1 panel · 1 character   |
      | 1      | https://example.com/article/mock-error:no-characters  | 1 panel                 |
