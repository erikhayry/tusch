Feature: The writer of a comic

  Cover and settings has a "Writer" under the title. The cover then says "By" and the name, in
  the editor, the Reader, the downloaded file and print (#1030).

  @REQ-1030-1
  Scenario: Say who made a comic
    Given I made a comic from the article "https://example.com/article"
    When I write "Erik and Sara" as its writer in Cover and settings
    Then the cover says "By Erik and Sara" under the title in the editor, also after a reload
    And it says so in the Reader too

  @REQ-1030-2
  Scenario: The downloaded comic says who made it
    Given I made a comic from the article "https://example.com/article"
    And I wrote "Erik" as its writer in Cover and settings
    When I download it and open the file with no network
    Then "By Erik" is under the title

  @REQ-1030-3
  Scenario: A quick strip says it under its title
    Given I made a quick strip from the article "https://example.com/article"
    And I wrote "Erik" as its writer in Cover and settings
    When I open the viewer on a 320 px wide phone
    Then "By Erik" is under the title

  @REQ-1030-4
  Scenario: Take the writer away again
    Given I made a comic from the article "https://example.com/article"
    And I wrote "Erik" as its writer in Cover and settings
    When I empty its writer in Cover and settings
    Then neither the editor nor the Reader says who made it

  @REQ-1030-5
  Scenario: Undo the writer
    Given I made a comic from the article "https://example.com/article"
    And I wrote "Erik" as its writer in Cover and settings
    When I write "Sara" as its writer in Cover and settings
    And I press "Undo"
    Then the cover says "By Erik" under the title in the editor, also after a reload
