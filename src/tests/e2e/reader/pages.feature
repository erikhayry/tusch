Feature: Pages in the reader and the downloaded comic

  # A comic of 3 panels: "the panels that were 1 and 3" are all it shows.
  @REQ-593-12
  Scenario: The reader shows only the panels on a page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I moved panel 2 to "Page 1, not in comic"
    When I read the comic on a landscape screen
    Then it shows the panels that were 1 and 3, one page each, and no empty page

  @REQ-593-13
  Scenario: The downloaded file shows only the panels on a page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I moved panel 2 to "Page 1, not in comic"
    When I download the comic and open the file on a landscape screen
    Then it shows the panels that were 1 and 3, one page each, and no empty page
