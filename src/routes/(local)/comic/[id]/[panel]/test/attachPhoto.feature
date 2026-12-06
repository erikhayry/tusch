Feature: Attach a photo to a panel image

  @REQ-354-1
  Scenario: Attach a photo and remove it again
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach a PNG photo
    Then I see a preview of the photo and a way to remove it
    When I remove the photo
    Then the preview is gone

  @REQ-354-2
  Scenario: A photo is sent with the instructions
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach a PNG photo
    And I type the instructions "Use the house in the photo as the background"
    And I add the image
    Then the request has the photo and the instructions
    And the panel has the new image

  @REQ-354-3
  Scenario: A removed photo is not sent
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach a PNG photo
    And I remove the photo
    And I add the image
    Then the request has no photo

  @REQ-354-4
  Scenario: A photo is sent with the current image and a character
    Given I made a comic from the article "https://example.com/article"
    And its first and second panels have an image
    When I open panel 2
    And I include the current image
    And I pick a character from the other panel
    And I attach a PNG photo
    And I generate a new image
    Then the request has the photo, the current image and the character

  @REQ-354-5
  Scenario: Both formats get the photo
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    When I open panel 1
    And I attach a PNG photo
    And I add the image
    Then the request has the photo once
    And the panel has a portrait and a landscape image

  @REQ-354-6
  Scenario: A large photo is scaled down before it is sent
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach a 6000 by 4000 PNG photo
    And I add the image
    Then the panel has the new image
    And the request is under 4 MB and the photo is smaller than the file

  @REQ-354-7
  Scenario Outline: A file that is not a usable image is refused
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach <file> as my photo
    Then I am asked to choose a PNG, JPEG or WebP image
    And no photo preview is shown
    And no request is sent

    Examples:
      | file               |
      | a text file        |
      | a corrupt PNG file  |

  @REQ-354-8
  Scenario: The photo is used once and not kept
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach a PNG photo
    And I add the image
    Then the panel has the new image
    And no photo is attached
    When I reload the page
    Then my browser storage holds no copy of the photo

  @REQ-354-9
  Scenario: The photo stays attached when generating fails
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach a PNG photo
    And I type the instructions "mock-error:upstream"
    And I add the image
    Then I see an error
    And the photo is still attached
