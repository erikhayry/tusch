Feature: The viewer's header, ending block and printing

  @REQ-299-1
  Scenario Outline: The viewer has its own sticky header
    Given I made a comic with a cover and an image for its first panel from the article "https://example.com/article"
    When I read the comic on <screen>
    Then <check>

    Examples:
      | screen             | check                                                                                                                         |
      | a landscape screen | its only banner holds "Back to editing", the title as plain text on one line with an ellipsis, "Download comic" and "Theme", with no wordmark and no navigation |
      | a landscape screen | the header stays at the top when I scroll to the last panel                                                                   |
      | a phone            | "Back to editing" and "Download comic" are icon buttons of at least 36 px with those names, which Tab reaches                 |

  @REQ-299-2
  Scenario Outline: The viewer ends with an ending block
    Given I made <comic> from the article "https://example.com/article"
    When I read it to the end
    Then after the last panel it shows "The end", <count> and a hidden "·", and the links "Download comic", "Back to editing" and "All comics"
    And "All comics" opens my library, and "Back to editing" opens its comic page

    Examples:
      | comic                                               | count           |
      | a comic with a cover and an image for its first panel | the panel count |
      | a one-panel comic                                   | "1 panel"       |

  @REQ-89-1
  Scenario Outline: Printing uses A4 portrait pages with the comic's pages
    Given I made a comic with a cover and an image for its first panel from the article "https://example.com/article"
    When I print <target>
    Then the cover and every panel are kept whole, and each panel starts a new page
    And the cover and every panel fit on an A4 page, with panel 1's captions and speech over its image

    Examples:
      | target            |
      | the viewer        |
      | the downloaded file |

  @REQ-89-2
  Scenario Outline: Printed pages are white with dark text
    Given I made <comic> from the article "https://example.com/article"
    When I print <target>
    Then <check>

    Examples:
      | comic                                                 | target              | check                                                         |
      | a comic with a cover and an image for its first panel | the viewer          | the page is white with dark text, and colour contrast passes  |
      | a comic with a cover and an image for its first panel | the downloaded file | the page is white with dark text, and colour contrast passes  |
      | a comic without a cover or panel images               | the viewer          | the cover and every panel are outlined frames with no fill    |

  @REQ-89-3
  Scenario: Printing hides the viewer's chrome
    Given I made a comic with a cover and an image for its first panel from the article "https://example.com/article"
    When I print the viewer
    Then the header and the ending block's links are hidden, but "The end" and the panel count are printed

  @REQ-89-4
  Scenario Outline: Printing shows the portrait variant
    Given I made a comic with a cover and an image for its first panel from the article "https://example.com/article"
    When I print <target> on a landscape page
    Then the cover and panel 1 show their portrait images

    Examples:
      | target              |
      | the viewer          |
      | the downloaded file |
